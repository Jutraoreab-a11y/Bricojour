-- =====================================================================
-- 24/12/2026 : paiement protégé (principe Vinted)
--  1. Fin d'intervention : la transaction est créée et le montant encaissé
--     sur le compte de paiement Fabrico (Stripe), où il reste gardé.
--  2. Il est versé à l'intervenant, commission déduite, quand le client
--     confirme que tout est OK, ou automatiquement après 48 h sans signalement.
--  3. Un signalement gèle le versement : le support verse, rembourse en
--     partie ou rembourse en totalité.
--  Délai à garder aligné avec PROTECTION_HOURS dans src/lib/config.ts.
-- =====================================================================

alter type public.transaction_status add value if not exists 'refunded';

alter table public.missions
  add column if not exists dispute_reason text,
  add column if not exists disputed_at    timestamptz;

alter table public.transactions
  add column released_at      timestamptz,
  add column release_mode     text check (release_mode in ('client', 'auto', 'support')),
  add column refund_amount    int not null default 0,
  add column payout_amount    int,                     -- null : net_provider_payout en entier
  add column refunded_at      timestamptz,
  add column stripe_refund_id text,
  add column reminded_at      timestamptz,
  add constraint refund_within_gross check (refund_amount between 0 and gross_amount),
  add constraint payout_within_net   check (payout_amount between 0 and net_provider_payout),
  add constraint final_split_covered check (gross_amount - refund_amount - coalesce(payout_amount, net_provider_payout) >= 0);

comment on column public.transactions.released_at is 'Accord de versement : rien ne part vers l’intervenant tant que cette date est vide';

-- Chaque partie voit où en est son argent, jamais les frais de l'autre.
create or replace view public.client_transactions as
  select id, mission_id, labor_amount, platform_fee_client, materials_reimbursement,
         gross_amount, status, created_at, captured_at, discount_amount,
         refund_amount, refunded_at, released_at
  from public.transactions
  where client_id = auth.uid();

create or replace view public.provider_transactions as
  select id, mission_id, labor_amount, platform_fee_provider, materials_reimbursement,
         net_provider_payout, status, created_at, transferred_at,
         coalesce(payout_amount, net_provider_payout) as payout_amount, captured_at, released_at
  from public.transactions
  where provider_id = auth.uid();

revoke all on public.client_transactions, public.provider_transactions from anon, authenticated;
grant select on public.client_transactions, public.provider_transactions to authenticated;

-- ---------- Fin d'intervention : ouvre la transaction ----------
create or replace function public.submit_completion(
  p_mission_id   uuid,
  p_actual_hours numeric,
  p_expenses     jsonb default '[]'::jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_m      public.missions;
  v_max    numeric;
  v_list   jsonb := coalesce(p_expenses, '[]'::jsonb);
  v_e      jsonb;
  v_label  text;
  v_amount int;
  v_photo  text;
  v_total  int := 0;
  v_first  text;
  v_labor  int;
  v_fee      int;
  v_discount int := 0;
begin
  select * into v_m from public.missions where id = p_mission_id for update;
  if v_m.id is null or v_m.worker_id is distinct from auth.uid() or v_m.status <> 'in_progress' then
    raise exception 'Clôture impossible';
  end if;

  select max_hours into v_max from public.categories where id = v_m.category_id;
  if p_actual_hours is null or p_actual_hours <= 0 or p_actual_hours > v_max then
    raise exception 'Durée invalide (maximum % h)', v_max;
  end if;

  if jsonb_typeof(v_list) <> 'array' or jsonb_array_length(v_list) > 10 then
    raise exception 'Liste de matériel invalide (10 lignes maximum)';
  end if;

  delete from public.expenses_materials where mission_id = p_mission_id;

  for v_e in select value from jsonb_array_elements(v_list) loop
    v_label  := btrim(v_e ->> 'label');
    v_amount := nullif(v_e ->> 'amount_cents', '')::int;
    v_photo  := v_e ->> 'photo_path';
    if v_label is null or char_length(v_label) < 2 then
      raise exception 'Chaque matériel doit avoir un libellé';
    end if;
    if v_amount is null or v_amount <= 0 then
      raise exception 'Montant invalide pour « % »', v_label;
    end if;
    if v_photo is null or v_photo not like auth.uid()::text || '/%' then
      raise exception 'Photo du ticket obligatoire pour « % »', v_label;
    end if;

    insert into public.expenses_materials (mission_id, worker_id, label, amount_cents, photo_path)
    values (p_mission_id, auth.uid(), left(v_label, 120), v_amount, v_photo);

    v_total := v_total + v_amount;
    v_first := coalesce(v_first, v_photo);
  end loop;

  if v_total > 20000 then
    raise exception 'Le matériel imprévu ne peut pas dépasser 200 € par mission';
  end if;

  v_labor := round(v_m.hourly_rate_cents * greatest(p_actual_hours, v_m.min_billed_hours));
  if v_m.authorized_amount_cents is not null
     and v_labor + round(v_labor * 0.20) + v_total > v_m.authorized_amount_cents then
    raise exception 'Le total dépasse le montant bloqué sur la carte du client (% €)',
      round(v_m.authorized_amount_cents / 100.0, 2);
  end if;

  update public.missions set
    actual_hours        = p_actual_hours,
    material_cents      = v_total,
    material_photo_path = v_first,
    material_status     = (case when v_total > 0 then 'pending' else 'none' end)::public.material_status,
    status              = 'awaiting_validation',
    finished_at         = now()
  where id = p_mission_id
  returning * into v_m;

  -- Réduction fidélité : figée maintenant, car le montant encaissé en dépend
  v_fee := round(v_m.labor_cents * 0.20)::int;
  if exists (select 1 from public.mission_loyalty where mission_id = p_mission_id and use_discount)
     and public.loyalty_balance_of(v_m.client_id) >= 100 then
    v_discount := round((v_m.labor_cents + v_fee) * 0.10)::int;
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    values (v_m.client_id, v_m.id, -100, 'redeemed')
    on conflict (mission_id, reason) do nothing;
    update public.mission_loyalty set discount_cents = v_discount where mission_id = p_mission_id;
  end if;

  insert into public.transactions (
    mission_id, client_id, provider_id, labor_amount,
    gross_amount, platform_fee_client, platform_fee_provider, discount_amount,
    net_provider_payout, materials_reimbursement, stripe_payment_intent_id
  ) values (
    v_m.id, v_m.client_id, v_m.worker_id, v_m.labor_cents,
    v_m.labor_cents + v_fee - v_discount + v_total, v_fee, v_m.platform_fee_cents, v_discount,
    v_m.labor_cents - v_m.platform_fee_cents + v_total, v_total,
    v_m.stripe_payment_intent_id
  )
  on conflict (mission_id) do nothing;
end $$;

-- ---------- Montants client : la réduction est figée dès la fin d'intervention ----------
create or replace function public.mission_client_amounts(p_mission_id uuid)
returns table (
  labor_cents        int,
  client_fee_cents   int,
  materials_cents    int,
  discount_cents     int,
  client_total_cents int
)
language sql stable security definer set search_path = public as $$
  with base as (
    select m.labor_cents as labor,
           round(m.labor_cents * 0.20)::int as fee,
           case when m.material_status in ('pending', 'approved') then m.material_cents else 0 end as materials,
           case
             when m.finished_at is not null then coalesce(ml.discount_cents, 0)
             when coalesce(ml.use_discount, false) and public.loyalty_balance_of(m.client_id) >= 100
               then round((m.labor_cents + round(m.labor_cents * 0.20)) * 0.10)::int
             else 0
           end as discount
    from public.missions m
    left join public.mission_loyalty ml on ml.mission_id = m.id
    where m.id = p_mission_id
      and (m.client_id = auth.uid() or public.is_admin())
  )
  select labor, fee, materials, discount, labor + fee - discount + materials from base;
$$;

-- ---------- Accord de versement (usage interne) ----------
create or replace function public.release_transaction(p_mission_id uuid, p_mode text, p_refund_percent int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_t      public.transactions;
  v_refund int;
  v_payout int;
  v_points int;
begin
  select * into v_t from public.transactions where mission_id = p_mission_id for update;
  if v_t.id is null or v_t.released_at is not null then
    raise exception 'Paiement introuvable ou déjà traité';
  end if;

  v_refund := round(v_t.gross_amount * p_refund_percent / 100.0)::int;
  v_payout := v_t.net_provider_payout - round(v_t.net_provider_payout * p_refund_percent / 100.0)::int;

  update public.transactions
  set released_at = now(), release_mode = p_mode, refund_amount = v_refund, payout_amount = v_payout
  where id = v_t.id;

  if p_refund_percent = 100 then
    -- Remboursement total : intervention annulée, points utilisés rendus
    update public.missions set status = 'cancelled', cancelled_at = now() where id = p_mission_id;
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    select client_id, mission_id, -points, 'adjustment'
    from public.loyalty_ledger where mission_id = p_mission_id and reason = 'redeemed'
    on conflict (mission_id, reason) do nothing;
    return;
  end if;

  update public.expenses_materials set status = 'approved' where mission_id = p_mission_id;
  update public.missions set
    material_status = (case when material_cents > 0 then 'approved' else 'none' end)::public.material_status,
    status          = 'completed',
    validated_at    = now()
  where id = p_mission_id;

  -- 1 point par euro réellement payé, hors matériel
  v_points := floor((v_t.gross_amount - v_t.materials_reimbursement) * (100 - p_refund_percent) / 10000.0)::int;
  if v_points > 0 then
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    values (v_t.client_id, p_mission_id, v_points, 'earned')
    on conflict (mission_id, reason) do nothing;
  end if;
end $$;

-- ---------- Le client confirme que tout est OK ----------
create or replace function public.validate_completion(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.missions
  where id = p_mission_id and client_id = auth.uid() and status = 'awaiting_validation' for update;
  if not found then
    raise exception 'Validation impossible';
  end if;
  perform public.release_transaction(p_mission_id, 'client', 0);
end $$;

-- ---------- Le client signale un problème ----------
drop function if exists public.dispute_completion(uuid);
create function public.dispute_completion(p_mission_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Expliquez le problème en quelques mots (10 caractères minimum)';
  end if;
  update public.missions
  set status = 'disputed', disputed_at = now(), dispute_reason = left(btrim(p_reason), 1000)
  where id = p_mission_id and client_id = auth.uid() and status = 'awaiting_validation';
  if not found then
    raise exception 'Le délai pour signaler un problème est passé';
  end if;
end $$;

-- ---------- Versement automatique après 48 h, si l'argent est bien encaissé ----------
create or replace function public.release_due_transactions()
returns setof uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  for v_id in
    select m.id from public.missions m
    join public.transactions t on t.mission_id = m.id
    where m.status = 'awaiting_validation' and t.status = 'captured' and t.released_at is null
      and t.captured_at < now() - interval '48 hours'
    order by m.finished_at
    limit 100
    for update of m skip locked
  loop
    perform public.release_transaction(v_id, 'auto', 0);
    return next v_id;
  end loop;
end $$;

-- ---------- Décision du support sur un signalement ----------
create or replace function public.resolve_dispute(p_mission_id uuid, p_refund_percent int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_refund_percent is null or p_refund_percent not between 0 and 100 then
    raise exception 'Pourcentage de remboursement invalide';
  end if;
  perform 1 from public.missions where id = p_mission_id and status = 'disputed' for update;
  if not found then
    raise exception 'Ce signalement est déjà traité';
  end if;
  perform public.release_transaction(p_mission_id, 'support', p_refund_percent);
end $$;

revoke execute on function
  public.release_transaction(uuid, text, int), public.release_due_transactions(), public.resolve_dispute(uuid, int)
  from public, anon, authenticated;
grant execute on function public.release_due_transactions(), public.resolve_dispute(uuid, int) to service_role;
revoke execute on function public.dispute_completion(uuid, text), public.validate_completion(uuid),
  public.submit_completion(uuid, numeric, jsonb), public.mission_client_amounts(uuid) from public, anon;
grant execute on function public.dispute_completion(uuid, text), public.validate_completion(uuid),
  public.submit_completion(uuid, numeric, jsonb), public.mission_client_amounts(uuid) to authenticated, service_role;
