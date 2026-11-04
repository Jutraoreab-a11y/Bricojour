-- =====================================================================
-- 04/11/2026
--  1. Paiements uniquement sur la plateforme : masquage automatique des
--     téléphones, e-mails et IBAN écrits dans la messagerie (en base, donc
--     impossible à contourner depuis l'application).
--  2. Programme de fidélité client : 1 point par euro payé hors matériel ;
--     dès 100 points, -10 % sur la main-d'œuvre et les frais de service de la
--     prochaine intervention (100 points déduits).
--     La réduction est prise sur la marge Bricojour : le versement à
--     l'intervenant ne change pas, et il ne voit jamais la réduction.
--  Valeurs à garder alignées avec LOYALTY dans src/lib/config.ts.
-- =====================================================================

-- ---------- 1. Masquage des coordonnées dans la messagerie ----------
create or replace function public.mask_contact_details(p text)
returns text language sql immutable as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(p,
                 -- IBAN (avant les numéros, car il contient des chiffres)
                 '\m[A-Za-z]{2}[0-9]{2}([ -]?[0-9A-Za-z]{4}){3,7}([ -]?[0-9A-Za-z]{1,3})?\M',
                 '[coordonnées bancaires masquées]', 'g'),
               -- e-mails
               '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[e-mail masqué]', 'g'),
             -- numéros internationaux +33 / 0033
             '(\+|00)[ .-]*3[ .-]*3[ .-]*(\(0\))?[ .-]*[1-9]([ .-]*[0-9]){8}', '[numéro masqué]', 'g'),
           -- numéros français 0X XX XX XX XX
           '\m0[ .-]*[1-9]([ .-]*[0-9]){8}\M', '[numéro masqué]', 'g');
$$;

alter table public.chat_messages
  add column if not exists masked boolean not null default false;

create or replace function public.chat_messages_mask()
returns trigger language plpgsql as $$
declare
  v_masked text;
begin
  if new.body is not null then
    v_masked := public.mask_contact_details(new.body);
    new.masked := v_masked is distinct from new.body;
    new.body := v_masked;
  end if;
  return new;
end $$;

drop trigger if exists chat_messages_mask on public.chat_messages;
create trigger chat_messages_mask
  before insert or update of body on public.chat_messages
  for each row execute function public.chat_messages_mask();

-- ---------- 2. Programme de fidélité ----------
create type public.loyalty_reason as enum ('earned', 'redeemed', 'adjustment');

create table public.loyalty_ledger (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.users (id) on delete cascade,
  mission_id uuid references public.missions (id) on delete set null,
  points     int  not null check (points <> 0),
  reason     public.loyalty_reason not null,
  created_at timestamptz not null default now(),
  unique (mission_id, reason)
);
create index loyalty_ledger_client_idx on public.loyalty_ledger (client_id, created_at desc);

-- Choix « utiliser ma réduction » fait à la réservation. Table séparée de
-- `missions` (que l'intervenant peut lire) : la réduction reste invisible pour lui.
create table public.mission_loyalty (
  mission_id     uuid primary key references public.missions (id) on delete cascade,
  client_id      uuid not null references public.users (id) on delete cascade,
  use_discount   boolean not null default false,
  discount_cents int not null default 0 check (discount_cents >= 0),
  created_at     timestamptz not null default now()
);

alter table public.loyalty_ledger  enable row level security;
alter table public.mission_loyalty enable row level security;

create policy "fidélité: lecture de ses points" on public.loyalty_ledger
  for select to authenticated using (client_id = auth.uid() or public.is_admin());
create policy "fidélité: lecture de ses réductions" on public.mission_loyalty
  for select to authenticated using (client_id = auth.uid() or public.is_admin());

-- Solde d'un client (usage interne)
create or replace function public.loyalty_balance_of(p_client uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.loyalty_ledger where client_id = p_client;
$$;
revoke execute on function public.loyalty_balance_of(uuid) from public, anon, authenticated;

-- Solde du client connecté
create or replace function public.loyalty_balance()
returns int language sql stable security definer set search_path = public as $$
  select public.loyalty_balance_of(auth.uid());
$$;
revoke execute on function public.loyalty_balance() from anon;

-- À la réservation : le client demande à utiliser sa réduction (100 points requis)
create or replace function public.use_loyalty_discount(p_mission_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_m public.missions;
begin
  select * into v_m from public.missions where id = p_mission_id;
  if v_m.id is null or v_m.client_id is distinct from auth.uid() or v_m.status <> 'pending_payment' then
    raise exception 'Réduction impossible pour cette demande';
  end if;
  if public.loyalty_balance_of(v_m.client_id) < 100 then
    return false;
  end if;
  insert into public.mission_loyalty (mission_id, client_id, use_discount)
  values (p_mission_id, v_m.client_id, true)
  on conflict (mission_id) do update set use_discount = true;
  return true;
end $$;
revoke execute on function public.use_loyalty_discount(uuid) from anon;

-- ---------- 3. Transactions : la réduction réduit la marge, pas le versement ----------
alter table public.transactions
  add column discount_amount int not null default 0 check (discount_amount >= 0);

alter table public.transactions
  drop constraint gross_is_consistent,
  drop constraint margin_is_consistent,
  drop column margin_connection_fee,
  drop column margin_admin_facilitation,
  drop column platform_margin;

alter table public.transactions
  add column platform_margin int generated always as (
    platform_fee_client + platform_fee_provider - discount_amount
  ) stored,
  add column margin_connection_fee int generated always as (
    (platform_fee_client + platform_fee_provider - discount_amount)
    - (platform_fee_client + platform_fee_provider - discount_amount) / 2
  ) stored,
  add column margin_admin_facilitation int generated always as (
    (platform_fee_client + platform_fee_provider - discount_amount) / 2
  ) stored,
  add constraint gross_is_consistent check (
    gross_amount = labor_amount + platform_fee_client - discount_amount + materials_reimbursement
  ),
  add constraint margin_is_consistent check (
    gross_amount - net_provider_payout = platform_fee_client + platform_fee_provider - discount_amount
  );

comment on column public.transactions.discount_amount is 'Réduction fidélité accordée au client, prise sur la marge (jamais sur le versement intervenant)';

-- Vue client : la réduction apparaît, la commission intervenant non
create or replace view public.client_transactions as
  select id, mission_id, labor_amount, platform_fee_client, materials_reimbursement,
         gross_amount, status, created_at, captured_at, discount_amount
  from public.transactions
  where client_id = auth.uid();

-- ---------- 4. Montants client (avec réduction prévue ou appliquée) ----------
drop function if exists public.mission_client_amounts(uuid);

create function public.mission_client_amounts(p_mission_id uuid)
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
             when m.status = 'completed' then coalesce(ml.discount_cents, 0)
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
revoke execute on function public.mission_client_amounts(uuid) from anon;

-- ---------- 5. Validation : réduction, points et transaction ----------
create or replace function public.validate_completion(p_mission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m          public.missions;
  v_materials  int;
  v_fee_client int;
  v_discount   int := 0;
  v_use        boolean;
  v_earned     int;
begin
  select * into v_m from public.missions where id = p_mission_id for update;
  if v_m.id is null or v_m.client_id is distinct from auth.uid() or v_m.status <> 'awaiting_validation' then
    raise exception 'Validation impossible';
  end if;

  update public.expenses_materials set status = 'approved' where mission_id = p_mission_id;

  select coalesce(sum(amount_cents), 0) into v_materials
  from public.expenses_materials where mission_id = p_mission_id;

  update public.missions set
    material_cents  = v_materials,
    material_status = (case when v_materials > 0 then 'approved' else 'none' end)::public.material_status,
    status          = 'completed',
    validated_at    = now()
  where id = p_mission_id
  returning * into v_m;

  v_fee_client := round(v_m.labor_cents * 0.20)::int;

  -- Réduction fidélité : uniquement si demandée ET toujours 100 points disponibles
  select use_discount into v_use from public.mission_loyalty where mission_id = p_mission_id for update;
  if coalesce(v_use, false) and public.loyalty_balance_of(v_m.client_id) >= 100 then
    v_discount := round((v_m.labor_cents + v_fee_client) * 0.10)::int;
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    values (v_m.client_id, v_m.id, -100, 'redeemed')
    on conflict (mission_id, reason) do nothing;
    update public.mission_loyalty set discount_cents = v_discount where mission_id = p_mission_id;
  end if;

  -- Points gagnés : 1 par euro payé, hors matériel
  v_earned := floor((v_m.labor_cents + v_fee_client - v_discount) / 100.0)::int;
  if v_earned > 0 then
    insert into public.loyalty_ledger (client_id, mission_id, points, reason)
    values (v_m.client_id, v_m.id, v_earned, 'earned')
    on conflict (mission_id, reason) do nothing;
  end if;

  insert into public.transactions (
    mission_id, client_id, provider_id, labor_amount,
    gross_amount, platform_fee_client, platform_fee_provider, discount_amount,
    net_provider_payout, materials_reimbursement, stripe_payment_intent_id
  ) values (
    v_m.id, v_m.client_id, v_m.worker_id, v_m.labor_cents,
    v_m.labor_cents + v_fee_client - v_discount + v_materials, v_fee_client, v_m.platform_fee_cents, v_discount,
    v_m.worker_payout_cents, v_materials,
    v_m.stripe_payment_intent_id
  )
  on conflict (mission_id) do nothing;
end $$;
