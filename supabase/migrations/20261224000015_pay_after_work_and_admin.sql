-- =====================================================================
-- 24/12/2026 : paiement après les travaux, 10 % + 10 %, page de pilotage
--  1. Publier une demande est gratuit : ni carte, ni somme bloquée.
--  2. Devis accepté sur place : le montant est réservé sur la carte, sans débit
--     (statut 'pending_capture'). Il est débité à la fin, avec le code du client
--     ou 48 h après la fin sans signalement.
--     Dans mission_quotes, 'paid' veut dire « accepté et garanti ».
--  3. 10 % côté client et 10 % côté intervenant. Personne ne lit la part de l'autre.
--  4. Administration : bloquer ou réactiver un compte ou une demande, supprimer
--     une demande avec un motif, répondre aux messages. Chaque action est gardée.
-- =====================================================================

-- ---------- Colonnes ----------
-- Ces montants calculés montraient à chacun les frais de l'autre. Les vrais montants
-- sont dans mission_quotes et transactions, lus par des vues séparées.
alter table public.missions
  drop column if exists platform_fee_cents, drop column if exists worker_fee_dossier_cents, drop column if exists worker_fee_declaratif_cents,
  drop column if exists client_fee_cents, drop column if exists client_fee_dossier_cents, drop column if exists client_fee_declaratif_cents,
  drop column if exists worker_payout_cents, drop column if exists client_total_cents,
  add column blocked_at     timestamptz,
  add column blocked_reason text check (char_length(blocked_reason) <= 1000),
  add column removed_at     timestamptz,
  add column removed_reason text check (char_length(removed_reason) <= 1000);

alter table public.users
  add column blocked_at     timestamptz,
  add column blocked_reason text check (char_length(blocked_reason) <= 1000);

alter table public.mission_quotes add column captured_amount int check (captured_amount >= 0);
update public.mission_quotes q set captured_amount = q.gross_amount
from public.transactions t where t.mission_id = q.mission_id and q.status = 'paid' and t.captured_at is not null and not t.is_test;

update public.categories set name = replace(name, ' & ', ' et ') where name like '% & %';

-- ---------- Messages au support et journal de l'administration ----------
create table public.support_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.users (id) on delete set null,
  email       text not null check (char_length(email) between 5 and 254),
  subject     text not null check (char_length(subject) between 3 and 120),
  message     text not null check (char_length(message) between 10 and 3000),
  status      text not null default 'open' check (status in ('open', 'closed')),
  reply       text check (char_length(reply) <= 3000),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
create index support_requests_status_idx on public.support_requests (status, created_at desc);
create table public.admin_actions (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid references public.users (id) on delete set null,
  action     text not null,
  user_id    uuid references public.users (id) on delete set null,
  mission_id uuid references public.missions (id) on delete set null,
  reason     text,
  email_sent boolean,
  created_at timestamptz not null default now()
);
create index admin_actions_created_idx on public.admin_actions (created_at desc);
alter table public.support_requests enable row level security;
alter table public.admin_actions enable row level security;
revoke all on public.support_requests, public.admin_actions from anon, authenticated;
grant all on public.support_requests, public.admin_actions to service_role;

-- ---------- Comptes : blocage réservé au serveur ----------
create or replace function public.protect_user_columns()
returns trigger language plpgsql as $$
begin
  if current_user ~ '(^|_)(authenticated|anon)$' then
    new.id                 := old.id;
    new.role               := old.role;
    new.kyc_status         := old.kyc_status;
    new.worker_status      := old.worker_status;
    new.rating_avg         := old.rating_avg;
    new.rating_count       := old.rating_count;
    new.stripe_account_id  := old.stripe_account_id;
    new.stripe_customer_id := old.stripe_customer_id;
    new.blocked_at         := old.blocked_at;
    new.blocked_reason     := old.blocked_reason;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin' and blocked_at is null);
$$;

create or replace function public.missions_guard_insert()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from unnest(coalesce(new.photo_paths, '{}')) p where p not like new.client_id::text || '/%') then
    raise exception 'Photo non autorisée';
  end if;
  if exists (select 1 from public.users where id = new.client_id and (blocked_at is not null or role = 'admin')) then
    raise exception 'Ce compte ne peut pas publier de demande';
  end if;
  if (select count(*) from public.missions where client_id = new.client_id and status in ('searching', 'matched')) >= 3 then
    raise exception 'Vous avez déjà 3 demandes ouvertes. Attendez qu’une intervention commence ou annulez-en une.';
  end if;
  new.blocked_at           := null;
  new.blocked_reason       := null;
  new.removed_at           := null;
  new.removed_reason       := null;
  new.satisfaction         := null;
  new.satisfaction_comment := null;
  new.confirmed_at         := null;
  new.searching_since      := null;
  if current_user ~ '(^|_)(authenticated|anon)$' then
    new.is_test                  := false;
    new.stripe_payment_intent_id := null;
    new.stripe_transfer_id       := null;
    new.authorized_amount_cents  := null;
  end if;
  return new;
end $$;

-- Une demande ou un compte bloqué ne peut plus être attribué.
create or replace function public.missions_guard_match()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.blocked_at is not null then
    raise exception 'Cette demande est suspendue';
  end if;
  if exists (select 1 from public.users where id = new.worker_id and blocked_at is not null) then
    raise exception 'Votre compte est bloqué';
  end if;
  return new;
end $$;
create trigger missions_guard_match before update of worker_id on public.missions
  for each row when (new.worker_id is not null and new.worker_id is distinct from old.worker_id)
  execute function public.missions_guard_match();

-- ---------- Mise en relation ----------
create or replace function public.eligible_workers(p_mission_id uuid)
returns table (worker_id uuid, distance_m int)
language sql stable security definer set search_path = public, extensions as $$
  select u.id, round(st_distance(u.base_location, m.location))::int
  from public.missions m
  join public.users u on u.id <> m.client_id
  where m.id = p_mission_id
    and m.status = 'searching'
    and m.blocked_at is null
    and u.role = 'worker'
    and u.worker_status = 'active'
    and u.kyc_status = 'verified'
    and u.blocked_at is null
    and u.is_available
    and u.base_location is not null
    and (m.is_test or exists (
      select 1 from public.worker_categories wc
      where wc.worker_id = u.id and wc.category_id = m.category_id and wc.status = 'approved'))
    and not exists (select 1 from public.proposals p where p.mission_id = m.id and p.worker_id = u.id)
    and st_dwithin(u.base_location, m.location, u.service_radius_km * 1000)
  order by 2;
$$;

create or replace function public.my_offers()
returns table (
  mission_id        uuid,
  title             text,
  category_name     text,
  area_label        text,
  distance_m        int,
  estimated_hours   numeric,
  hourly_rate_cents int,
  min_billed_hours  numeric,
  slot              public.mission_slot,
  photo_paths       text[],
  notified_at       timestamptz,
  is_test           boolean
)
language sql stable security definer set search_path = public as $$
  select m.id, m.title, c.name, m.area_label, p.distance_m, m.estimated_hours,
         m.hourly_rate_cents, m.min_billed_hours, m.slot, m.photo_paths, p.notified_at, m.is_test
  from public.proposals p
  join public.missions m   on m.id = p.mission_id
  join public.categories c on c.id = m.category_id
  where p.worker_id = auth.uid()
    and p.status = 'notified'
    and m.status = 'searching'
    and m.blocked_at is null
  order by p.distance_m nulls last, p.notified_at desc;
$$;

-- ---------- Devis : 10 % de chaque côté ----------
create or replace function public.send_quote(
  p_mission_id uuid, p_hours numeric, p_materials jsonb default '[]'::jsonb, p_note text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_m         public.missions;
  v_max       numeric;
  v_done      numeric;
  v_paid_mat  int;
  v_kind      text;
  v_list      jsonb := coalesce(p_materials, '[]'::jsonb);
  v_e         jsonb;
  v_label     text;
  v_amount    int;
  v_photo     text;
  v_total     int := 0;
  v_labor     int;
  v_fee       int;
  v_discount  int := 0;
  v_id        uuid;
begin
  select * into v_m from public.missions where id = p_mission_id for update;
  if v_m.id is null or v_m.worker_id is distinct from auth.uid() or v_m.status <> 'in_progress' then
    raise exception 'Devis impossible à ce stade';
  end if;
  if exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'sent'
             and paying_at > now() - interval '2 minutes') then
    raise exception 'Le client est en train d’accepter ce devis. Patientez un instant.';
  end if;

  select sum(hours), coalesce(sum(materials_amount), 0) into v_done, v_paid_mat
  from public.mission_quotes where mission_id = p_mission_id and status = 'paid';
  v_kind := case when v_done is null then 'initial' else 'extra' end;

  select max_hours into v_max from public.categories where id = v_m.category_id;
  if p_hours is null or p_hours < 0 or p_hours * 4 <> floor(p_hours * 4) then
    raise exception 'Durée invalide : comptez par quarts d’heure';
  end if;
  if v_kind = 'initial' and (p_hours < v_m.min_billed_hours or p_hours > v_max) then
    raise exception 'Le devis doit prévoir entre % h et % h', trim_scale(v_m.min_billed_hours), trim_scale(v_max);
  end if;
  if v_kind = 'extra' and v_done + p_hours > 8 then
    raise exception 'Une intervention ne peut pas dépasser 8 h au total';
  end if;

  if jsonb_typeof(v_list) <> 'array' or jsonb_array_length(v_list) > 10 then
    raise exception 'Liste de matériel invalide (10 lignes maximum)';
  end if;

  update public.mission_quotes set status = 'replaced', answered_at = now()
  where mission_id = p_mission_id and status = 'sent';

  v_labor := round(v_m.hourly_rate_cents * p_hours)::int;
  v_fee   := round(v_labor * 0.10)::int;
  if v_kind = 'initial' and not v_m.is_test
     and exists (select 1 from public.mission_loyalty where mission_id = p_mission_id and use_discount)
     and public.loyalty_balance_of(v_m.client_id) >= 100 then
    v_discount := round((v_labor + v_fee) * 0.10)::int;
  end if;

  insert into public.mission_quotes (mission_id, worker_id, kind, hours, note, labor_amount,
    platform_fee_client, platform_fee_provider, discount_amount)
  values (p_mission_id, auth.uid(), v_kind, p_hours, nullif(left(btrim(coalesce(p_note, '')), 500), ''),
    v_labor, v_fee, v_fee, v_discount)
  returning id into v_id;

  for v_e in select value from jsonb_array_elements(v_list) loop
    v_label  := btrim(v_e ->> 'label');
    v_amount := nullif(v_e ->> 'amount_cents', '')::int;
    v_photo  := nullif(v_e ->> 'photo_path', '');
    if v_label is null or char_length(v_label) < 2 then
      raise exception 'Chaque matériel doit avoir un libellé';
    end if;
    if v_amount is null or v_amount <= 0 or v_amount > 20000 then
      raise exception 'Montant invalide pour « % »', v_label;
    end if;
    if v_photo is not null and v_photo not like auth.uid()::text || '/%' then
      raise exception 'Photo non autorisée';
    end if;
    insert into public.expenses_materials (mission_id, quote_id, worker_id, label, amount_cents, photo_path)
    values (p_mission_id, v_id, auth.uid(), left(v_label, 120), v_amount, v_photo);
    v_total := v_total + v_amount;
  end loop;

  if v_total + v_paid_mat > 20000 then
    raise exception 'Le matériel ne peut pas dépasser 200 € par mission';
  end if;
  if v_labor + v_total < 100 then
    raise exception 'Ajoutez du temps ou du matériel à ce devis';
  end if;
  update public.mission_quotes set materials_amount = v_total where id = v_id;
  return v_id;
end $$;

-- Devis accepté : montant réservé sur la carte, pas encore débité.
create or replace function public.mark_quote_paid(p_quote_id uuid, p_payment_intent text, p_charge text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_q public.mission_quotes;
  v_m public.missions;
begin
  select m.* into v_m from public.missions m
  join public.mission_quotes q on q.mission_id = m.id where q.id = p_quote_id for update of m;
  select * into v_q from public.mission_quotes where id = p_quote_id for update;
  if v_q.id is null then return false; end if;
  if v_q.status = 'paid' then return true; end if;
  if v_q.status <> 'sent' or v_m.status <> 'in_progress' then return false; end if;

  update public.mission_quotes
  set status = 'paid', answered_at = now(), paying_at = null,
      stripe_payment_intent_id = p_payment_intent, stripe_charge_id = p_charge
  where id = v_q.id;
  update public.expenses_materials set status = 'approved' where quote_id = v_q.id;

  insert into public.transactions (
    mission_id, client_id, provider_id, labor_amount, gross_amount, platform_fee_client, platform_fee_provider,
    discount_amount, net_provider_payout, materials_reimbursement, stripe_payment_intent_id, stripe_charge_id,
    status, is_test
  ) values (
    v_m.id, v_m.client_id, v_m.worker_id, v_q.labor_amount, v_q.gross_amount, v_q.platform_fee_client,
    v_q.platform_fee_provider, v_q.discount_amount, v_q.net_amount, v_q.materials_amount,
    p_payment_intent, p_charge, 'pending_capture', v_m.is_test
  )
  on conflict (mission_id) do update set
    labor_amount            = transactions.labor_amount + excluded.labor_amount,
    gross_amount            = transactions.gross_amount + excluded.gross_amount,
    platform_fee_client     = transactions.platform_fee_client + excluded.platform_fee_client,
    platform_fee_provider   = transactions.platform_fee_provider + excluded.platform_fee_provider,
    discount_amount         = transactions.discount_amount + excluded.discount_amount,
    net_provider_payout     = transactions.net_provider_payout + excluded.net_provider_payout,
    materials_reimbursement = transactions.materials_reimbursement + excluded.materials_reimbursement;

  update public.missions set
    actual_hours    = coalesce(actual_hours, 0) + v_q.hours,
    material_cents  = material_cents + v_q.materials_amount,
    material_status = (case when material_cents + v_q.materials_amount > 0 then 'approved' else 'none' end)::public.material_status
  where id = v_m.id;

  if v_q.discount_amount > 0 then
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    values (v_m.client_id, v_m.id, -100, 'redeemed') on conflict (mission_id, reason) do nothing;
    update public.mission_loyalty set discount_cents = v_q.discount_amount where mission_id = v_m.id;
  end if;
  return true;
end $$;

create or replace function public.withdraw_mission(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.missions where id = p_mission_id and worker_id = auth.uid()
    and status in ('matched', 'in_progress') for update;
  if not found or exists (select 1 from public.mission_quotes where mission_id = p_mission_id
      and (status = 'paid' or (status = 'sent' and paying_at > now() - interval '2 minutes'))) then
    raise exception 'Vous ne pouvez plus rendre cette mission : le devis est accepté';
  end if;
  update public.mission_quotes set status = 'replaced', answered_at = now() where mission_id = p_mission_id and status = 'sent';
  delete from public.chats where mission_id = p_mission_id;
  update public.proposals set status = 'declined', responded_at = now() where mission_id = p_mission_id and worker_id = auth.uid();
  delete from public.proposals where mission_id = p_mission_id and status = 'lost';
  update public.missions set status = 'searching', worker_id = null, matched_at = null, started_at = null where id = p_mission_id;
end $$;

create or replace function public.finish_mission(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.missions where id = p_mission_id and worker_id = auth.uid() and status = 'in_progress' for update;
  if not found or not exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'paid') then
    raise exception 'Le client doit d’abord accepter le devis';
  end if;
  if exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'sent') then
    raise exception 'Le client n’a pas encore répondu à votre supplément';
  end if;
  update public.missions set status = 'awaiting_validation', finished_at = now() where id = p_mission_id;
end $$;

create or replace function public.release_due_transactions()
returns setof uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  for v_id in
    select m.id from public.missions m
    join public.transactions t on t.mission_id = m.id
    where m.status = 'awaiting_validation' and t.status in ('pending_capture', 'captured') and t.released_at is null
      and m.finished_at < now() - interval '48 hours'
    order by m.finished_at
    limit 100
    for update of m skip locked
  loop
    perform public.release_transaction(v_id, 'auto', 0);
    return next v_id;
  end loop;
end $$;

-- ---------- Administration ----------
-- Supprime une demande. Un devis déjà accepté est annulé : rien n'est débité, ou tout est rendu.
create function public.admin_remove_mission(p_mission_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m public.missions;
begin
  select * into v_m from public.missions where id = p_mission_id for update;
  if v_m.id is null or v_m.status in ('completed', 'cancelled') then
    raise exception 'Cette demande est déjà terminée ou annulée';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Écrivez la raison (10 caractères minimum)';
  end if;
  if exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'sent'
             and paying_at > now() - interval '2 minutes') then
    raise exception 'Le client est en train d’accepter un devis. Réessayez dans deux minutes.';
  end if;
  update public.mission_quotes set status = 'replaced', answered_at = now() where mission_id = p_mission_id and status = 'sent';
  if exists (select 1 from public.transactions where mission_id = p_mission_id and released_at is null) then
    perform public.release_transaction(p_mission_id, 'support', 100);
  end if;
  update public.missions set status = 'cancelled', cancelled_at = now(), removed_at = now(),
    removed_reason = left(btrim(p_reason), 1000) where id = p_mission_id;
  update public.proposals set status = 'expired', responded_at = now() where mission_id = p_mission_id and status = 'notified';
end $$;

revoke execute on function public.missions_guard_match(), public.admin_remove_mission(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_remove_mission(uuid, text) to service_role;
