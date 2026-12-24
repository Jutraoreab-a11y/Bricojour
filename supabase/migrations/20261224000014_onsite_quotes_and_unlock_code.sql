-- =====================================================================
-- 24/12/2026 : devis sur place, payé avant les travaux, débloqué par code
--  1. Réservation : 50 € bloqués sur la carte (aucun débit).
--  2. Sur place : l'intervenant envoie un devis ; le client l'accepte en
--     glissant et paie. L'argent est gardé par Fabrico.
--  3. Temps ou matériel en plus : devis de supplément, payé de la même façon.
--  4. Fin : « très bien » ou « assez bon » crée un code à 4 chiffres. Saisi par
--     l'intervenant, il débloque son argent. « Insatisfait » gèle l'argent.
--     Sans réponse du client, versement automatique 48 h après la fin.
--  5. Missions test (code promo) : même parcours, aucun euro réel.
--  6. Zone jusqu'à 100 km, point de départ par adresse ou position.
-- =====================================================================

-- ---------- Colonnes ----------
alter table public.missions
  add column is_test              boolean not null default false,
  add column searching_since      timestamptz,
  add column satisfaction         text check (satisfaction in ('tres_bien', 'assez_bon', 'insatisfait')),
  add column satisfaction_comment text check (char_length(satisfaction_comment) <= 1000),
  add column confirmed_at         timestamptz,
  drop constraint material_requires_photo;

alter table public.users
  add column base_address text check (char_length(base_address) <= 300),
  drop constraint users_service_radius_km_check,
  add constraint users_service_radius_km_check check (service_radius_km between 1 and 100);

alter table public.transactions
  add column is_test boolean not null default false,
  drop constraint transactions_release_mode_check,
  add constraint transactions_release_mode_check check (release_mode in ('client', 'code', 'auto', 'support'));

-- ---------- Devis ----------
create table public.mission_quotes (
  id                       uuid primary key default gen_random_uuid(),
  mission_id               uuid not null references public.missions (id) on delete cascade,
  worker_id                uuid not null references public.users (id),
  kind                     text not null check (kind in ('initial', 'extra')),
  status                   text not null default 'sent' check (status in ('sent', 'paid', 'refused', 'replaced')),
  hours                    numeric(4, 2) not null check (hours >= 0 and hours * 4 = floor(hours * 4)),
  note                     text check (char_length(note) <= 500),
  labor_amount             int not null check (labor_amount >= 0),
  platform_fee_client      int not null check (platform_fee_client >= 0),
  platform_fee_provider    int not null check (platform_fee_provider >= 0),
  discount_amount          int not null default 0 check (discount_amount >= 0),
  materials_amount         int not null default 0 check (materials_amount >= 0),
  gross_amount             int generated always as (labor_amount + platform_fee_client - discount_amount + materials_amount) stored,
  net_amount               int generated always as (labor_amount - platform_fee_provider + materials_amount) stored,
  paying_at                timestamptz,          -- paiement en cours : le devis ne peut pas changer
  created_at               timestamptz not null default now(),
  answered_at              timestamptz,
  stripe_payment_intent_id text unique,
  stripe_charge_id         text,
  stripe_refund_id         text,
  stripe_transfer_id       text
);
create index mission_quotes_mission_idx on public.mission_quotes (mission_id, created_at);
create unique index mission_quotes_one_open on public.mission_quotes (mission_id) where status = 'sent';

alter table public.mission_quotes enable row level security;
revoke all on public.mission_quotes from anon, authenticated;
grant all on public.mission_quotes to service_role;

alter table public.expenses_materials
  add column quote_id uuid references public.mission_quotes (id) on delete cascade,
  alter column photo_path drop not null;

-- Chaque partie voit son montant, jamais les frais de l'autre.
create view public.client_quotes as
  select q.id, q.mission_id, q.kind, q.status, q.hours, q.note, q.labor_amount, q.platform_fee_client,
         q.discount_amount, q.materials_amount, q.gross_amount, q.created_at, q.answered_at
  from public.mission_quotes q join public.missions m on m.id = q.mission_id
  where m.client_id = auth.uid();

create view public.provider_quotes as
  select id, mission_id, kind, status, hours, note, labor_amount, platform_fee_provider,
         materials_amount, net_amount, created_at, answered_at
  from public.mission_quotes
  where worker_id = auth.uid();

-- ---------- Code de déblocage : lisible par le client seul ----------
create table public.mission_codes (
  mission_id   uuid primary key references public.missions (id) on delete cascade,
  client_id    uuid not null references public.users (id),
  code         text not null,
  attempts     int not null default 0,
  locked_until timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.mission_codes enable row level security;
revoke all on public.mission_codes from anon, authenticated;
grant select on public.mission_codes to authenticated;
grant all on public.mission_codes to service_role;
create policy "codes: lecture par le client" on public.mission_codes
  for select to authenticated using (client_id = auth.uid());

-- ---------- Vues d'argent : signalent les missions test ----------
create or replace view public.client_transactions as
  select id, mission_id, labor_amount, platform_fee_client, materials_reimbursement,
         gross_amount, status, created_at, captured_at, discount_amount,
         refund_amount, refunded_at, released_at, is_test
  from public.transactions
  where client_id = auth.uid();

create or replace view public.provider_transactions as
  select id, mission_id, labor_amount, platform_fee_provider, materials_reimbursement,
         net_provider_payout, status, created_at, transferred_at,
         coalesce(payout_amount, net_provider_payout) as payout_amount, captured_at, released_at, is_test
  from public.transactions
  where provider_id = auth.uid();

revoke all on public.client_quotes, public.provider_quotes, public.client_transactions, public.provider_transactions from anon, authenticated;
grant select on public.client_quotes, public.provider_quotes, public.client_transactions, public.provider_transactions to authenticated;

-- ---------- Création : champs réservés au serveur ----------
create or replace function public.missions_guard_insert()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from unnest(coalesce(new.photo_paths, '{}')) p where p not like new.client_id::text || '/%') then
    raise exception 'Photo non autorisée';
  end if;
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

create or replace function public.missions_mark_searching()
returns trigger language plpgsql as $$
begin
  new.searching_since := now();
  return new;
end $$;
create trigger missions_mark_searching before update of status on public.missions
  for each row when (new.status = 'searching' and old.status is distinct from new.status)
  execute function public.missions_mark_searching();

-- ---------- Mise en relation ----------
-- Une mission test part aussi aux intervenants dont les compétences ne sont pas encore examinées.
create or replace function public.eligible_workers(p_mission_id uuid)
returns table (worker_id uuid, distance_m int)
language sql stable security definer set search_path = public, extensions as $$
  select u.id, round(st_distance(u.base_location, m.location))::int
  from public.missions m
  join public.users u on u.id <> m.client_id
  where m.id = p_mission_id
    and m.status = 'searching'
    and u.role = 'worker'
    and u.worker_status = 'active'
    and u.kyc_status = 'verified'
    and u.is_available
    and u.base_location is not null
    and (m.is_test or exists (
      select 1 from public.worker_categories wc
      where wc.worker_id = u.id and wc.category_id = m.category_id and wc.status = 'approved'))
    and not exists (select 1 from public.proposals p where p.mission_id = m.id and p.worker_id = u.id)
    and st_dwithin(u.base_location, m.location, u.service_radius_km * 1000)
  order by 2;
$$;

drop function public.my_offers();
create function public.my_offers()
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
  order by p.distance_m nulls last, p.notified_at desc;
$$;

-- ---------- L'intervenant envoie un devis (ou un supplément) ----------
drop function if exists public.submit_completion(uuid, numeric, jsonb);
drop function if exists public.validate_completion(uuid);
drop function if exists public.mission_client_amounts(uuid);

create function public.send_quote(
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
    raise exception 'Le client est en train de payer ce devis. Patientez un instant.';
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
  v_fee   := round(v_labor * 0.20)::int;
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

-- Réserve un devis le temps du paiement : un seul paiement à la fois, montant figé.
create function public.claim_quote(p_quote_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.mission_quotes q set paying_at = now()
  from public.missions m
  where q.id = p_quote_id and m.id = q.mission_id and m.client_id = auth.uid()
    and m.status = 'in_progress' and q.status = 'sent'
    and (q.paying_at is null or q.paying_at < now() - interval '2 minutes');
  return found;
end $$;

create function public.refuse_quote(p_quote_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.mission_quotes q set status = 'refused', answered_at = now()
  from public.missions m
  where q.id = p_quote_id and m.id = q.mission_id and m.client_id = auth.uid()
    and q.status = 'sent' and (q.paying_at is null or q.paying_at < now() - interval '2 minutes');
  if not found then
    raise exception 'Ce devis ne peut plus être refusé';
  end if;
end $$;

-- Paiement reçu (serveur). Faux : le devis n'est plus valable, l'argent doit être rendu.
create function public.mark_quote_paid(p_quote_id uuid, p_payment_intent text, p_charge text)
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
    status, captured_at, is_test
  ) values (
    v_m.id, v_m.client_id, v_m.worker_id, v_q.labor_amount, v_q.gross_amount, v_q.platform_fee_client,
    v_q.platform_fee_provider, v_q.discount_amount, v_q.net_amount, v_q.materials_amount,
    p_payment_intent, p_charge, 'captured', now(), v_m.is_test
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

-- ---------- Annuler, ou rendre une mission, tant que rien n'est payé ----------
create or replace function public.cancel_mission(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.missions where id = p_mission_id and client_id = auth.uid()
    and status in ('pending_payment', 'searching', 'matched', 'in_progress') for update;
  if not found or exists (select 1 from public.mission_quotes where mission_id = p_mission_id
      and (status = 'paid' or (status = 'sent' and paying_at > now() - interval '2 minutes'))) then
    raise exception 'Annulation impossible à ce stade';
  end if;
  update public.missions set status = 'cancelled', cancelled_at = now() where id = p_mission_id;
  update public.mission_quotes set status = 'replaced', answered_at = now() where mission_id = p_mission_id and status = 'sent';
  update public.proposals set status = 'expired', responded_at = now()
  where mission_id = p_mission_id and status = 'notified';
end $$;

create function public.withdraw_mission(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.missions where id = p_mission_id and worker_id = auth.uid()
    and status in ('matched', 'in_progress') for update;
  if not found or exists (select 1 from public.mission_quotes where mission_id = p_mission_id
      and (status = 'paid' or (status = 'sent' and paying_at > now() - interval '2 minutes'))) then
    raise exception 'Vous ne pouvez plus rendre cette mission : elle est payée';
  end if;
  update public.mission_quotes set status = 'replaced', answered_at = now() where mission_id = p_mission_id and status = 'sent';
  delete from public.chats where mission_id = p_mission_id;
  update public.proposals set status = 'declined', responded_at = now() where mission_id = p_mission_id and worker_id = auth.uid();
  delete from public.proposals where mission_id = p_mission_id and status = 'lost';
  update public.missions set status = 'searching', worker_id = null, matched_at = null, started_at = null where id = p_mission_id;
end $$;

-- ---------- Fin des travaux ----------
create function public.finish_mission(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.missions where id = p_mission_id and worker_id = auth.uid() and status = 'in_progress' for update;
  if not found or not exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'paid') then
    raise exception 'Le client doit d’abord payer le devis';
  end if;
  if exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'sent') then
    raise exception 'Le client n’a pas encore répondu à votre supplément';
  end if;
  update public.missions set status = 'awaiting_validation', finished_at = now() where id = p_mission_id;
end $$;

-- Un supplément abandonné par l'intervenant ne doit pas bloquer la fin.
create function public.withdraw_quote(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.mission_quotes set status = 'replaced', answered_at = now()
  where mission_id = p_mission_id and worker_id = auth.uid() and status = 'sent'
    and (paying_at is null or paying_at < now() - interval '2 minutes');
  if not found then
    raise exception 'Ce devis ne peut plus être retiré';
  end if;
end $$;

-- Le client est satisfait : son accord crée le code à donner à l'intervenant.
create function public.confirm_mission(p_mission_id uuid, p_level text, p_comment text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_m    public.missions;
  v_code text;
begin
  if p_level is null or p_level not in ('tres_bien', 'assez_bon') then
    raise exception 'Choisissez votre niveau de satisfaction';
  end if;
  select * into v_m from public.missions where id = p_mission_id and client_id = auth.uid() for update;
  if v_m.id is null or v_m.status not in ('in_progress', 'awaiting_validation')
     or not exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'paid') then
    raise exception 'Confirmation impossible à ce stade';
  end if;
  if exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'sent') then
    raise exception 'Répondez d’abord au supplément proposé';
  end if;

  v_code := lpad(((('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int) % 10000)::text, 4, '0');
  insert into public.mission_codes (mission_id, client_id, code) values (p_mission_id, v_m.client_id, v_code)
  on conflict (mission_id) do nothing;
  select code into v_code from public.mission_codes where mission_id = p_mission_id;

  update public.missions set
    status               = 'awaiting_validation',
    finished_at          = coalesce(finished_at, now()),
    confirmed_at         = coalesce(confirmed_at, now()),
    satisfaction         = p_level,
    satisfaction_comment = nullif(left(btrim(coalesce(p_comment, '')), 1000), '')
  where id = p_mission_id;
  return v_code;
end $$;

-- Le client n'est pas satisfait : l'argent est gelé.
create or replace function public.dispute_completion(p_mission_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Expliquez le problème en quelques mots (10 caractères minimum)';
  end if;
  if exists (select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'sent'
             and paying_at > now() - interval '2 minutes') then
    raise exception 'Un paiement est en cours. Patientez un instant.';
  end if;
  update public.missions
  set status = 'disputed', disputed_at = now(), dispute_reason = left(btrim(p_reason), 1000),
      finished_at = coalesce(finished_at, now()), satisfaction = 'insatisfait'
  where id = p_mission_id and client_id = auth.uid() and confirmed_at is null
    and (status = 'awaiting_validation' or (status = 'in_progress' and exists (
      select 1 from public.mission_quotes where mission_id = p_mission_id and status = 'paid')));
  if not found then
    raise exception 'Il n’est plus possible de signaler un problème ici';
  end if;
  update public.mission_quotes set status = 'replaced', answered_at = now() where mission_id = p_mission_id and status = 'sent';
end $$;

-- ---------- Accord de versement (usage interne) ----------
create or replace function public.release_transaction(p_mission_id uuid, p_mode text, p_refund_percent int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_t      public.transactions;
  v_m      public.missions;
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

  update public.missions set status = 'completed', validated_at = now()
  where id = p_mission_id returning * into v_m;

  -- Mission test : ni points, ni avis
  if v_t.is_test then return; end if;

  -- 1 point par euro réellement payé, hors matériel
  v_points := floor((v_t.gross_amount - v_t.materials_reimbursement) * (100 - p_refund_percent) / 10000.0)::int;
  if v_points > 0 then
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    values (v_t.client_id, p_mission_id, v_points, 'earned')
    on conflict (mission_id, reason) do nothing;
  end if;

  -- Le niveau de satisfaction devient l'avis du client
  if v_m.satisfaction is not null then
    insert into public.reviews (mission_id, reviewer_id, reviewee_id, rating, comment)
    values (p_mission_id, v_m.client_id, v_m.worker_id,
      case v_m.satisfaction when 'tres_bien' then 5 when 'assez_bon' then 4 else 2 end, v_m.satisfaction_comment)
    on conflict (mission_id, reviewer_id) do nothing;
  end if;
end $$;

-- ---------- L'intervenant saisit le code ----------
-- Renvoie un résultat au lieu d'une erreur : une erreur annulerait le comptage des essais.
create function public.unlock_payment(p_mission_id uuid, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_c public.mission_codes;
begin
  perform 1 from public.missions where id = p_mission_id and worker_id = auth.uid() and status = 'awaiting_validation' for update;
  if not found then return 'indisponible'; end if;
  select * into v_c from public.mission_codes where mission_id = p_mission_id for update;
  if v_c.mission_id is null then return 'pas_de_code'; end if;
  if v_c.locked_until > now() then return 'bloque'; end if;
  if v_c.code is distinct from btrim(p_code) then
    update public.mission_codes set
      attempts     = case when attempts >= 4 then 0 else attempts + 1 end,
      locked_until = case when attempts >= 4 then now() + interval '15 minutes' else null end
    where mission_id = p_mission_id;
    return 'faux';
  end if;
  perform public.release_transaction(p_mission_id, 'code', 0);
  return 'ok';
end $$;

-- ---------- Versement automatique 48 h après la fin ----------
create or replace function public.release_due_transactions()
returns setof uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  for v_id in
    select m.id from public.missions m
    join public.transactions t on t.mission_id = m.id
    where m.status = 'awaiting_validation' and t.status = 'captured' and t.released_at is null
      and m.finished_at < now() - interval '48 hours'
    order by m.finished_at
    limit 100
    for update of m skip locked
  loop
    perform public.release_transaction(v_id, 'auto', 0);
    return next v_id;
  end loop;
end $$;

-- ---------- Interventions laissées en plan (72 h après le démarrage) ----------
-- Payée : passe en attente du client, qui a 48 h pour réagir. Non payée : annulée.
create function public.close_stale_missions()
returns table (mission_id uuid, client_id uuid, worker_id uuid, payment_intent text, was_paid boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_m    public.missions;
  v_paid boolean;
begin
  for v_m in
    select * from public.missions m
    where (m.status = 'matched' and m.matched_at < now() - interval '24 hours')
       or (m.status = 'in_progress' and m.started_at < now() - interval '72 hours')
    limit 100 for update skip locked
  loop
    if exists (select 1 from public.mission_quotes q where q.mission_id = v_m.id and q.status = 'sent'
               and q.paying_at > now() - interval '2 minutes') then
      continue;
    end if;
    v_paid := exists (select 1 from public.mission_quotes q where q.mission_id = v_m.id and q.status = 'paid');
    update public.mission_quotes q set status = 'replaced', answered_at = now() where q.mission_id = v_m.id and q.status = 'sent';
    if v_paid then
      update public.missions m set status = 'awaiting_validation', finished_at = now() where m.id = v_m.id;
    else
      update public.missions m set status = 'cancelled', cancelled_at = now() where m.id = v_m.id;
    end if;
    mission_id := v_m.id; client_id := v_m.client_id; worker_id := v_m.worker_id;
    payment_intent := v_m.stripe_payment_intent_id; was_paid := v_paid;
    return next;
  end loop;
end $$;

-- ---------- Avis : jamais sur une mission test ----------
create or replace function public.reviews_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_m public.missions;
begin
  select * into v_m from public.missions where id = new.mission_id;
  if v_m.id is null or v_m.status <> 'completed' or v_m.is_test then
    raise exception 'La mission doit être terminée pour être notée';
  end if;
  if new.reviewer_id = v_m.client_id then
    new.reviewee_id := v_m.worker_id;
  elsif new.reviewer_id = v_m.worker_id then
    new.reviewee_id := v_m.client_id;
  else
    raise exception 'Accès refusé';
  end if;
  return new;
end $$;

-- ---------- Droits ----------
revoke execute on function
  public.send_quote(uuid, numeric, jsonb, text), public.claim_quote(uuid), public.refuse_quote(uuid),
  public.mark_quote_paid(uuid, text, text), public.cancel_mission(uuid), public.withdraw_mission(uuid),
  public.finish_mission(uuid), public.withdraw_quote(uuid), public.confirm_mission(uuid, text, text),
  public.dispute_completion(uuid, text), public.release_transaction(uuid, text, int), public.unlock_payment(uuid, text),
  public.release_due_transactions(), public.close_stale_missions(), public.my_offers(), public.eligible_workers(uuid)
  from public, anon, authenticated;
grant execute on function
  public.send_quote(uuid, numeric, jsonb, text), public.claim_quote(uuid), public.refuse_quote(uuid),
  public.cancel_mission(uuid), public.withdraw_mission(uuid), public.finish_mission(uuid), public.withdraw_quote(uuid),
  public.confirm_mission(uuid, text, text), public.dispute_completion(uuid, text), public.unlock_payment(uuid, text),
  public.my_offers()
  to authenticated, service_role;
grant execute on function public.mark_quote_paid(uuid, text, text), public.release_due_transactions(),
  public.close_stale_missions(), public.eligible_workers(uuid) to service_role;
