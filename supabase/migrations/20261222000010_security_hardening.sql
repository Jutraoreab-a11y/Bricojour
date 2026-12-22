-- =====================================================================
-- 22/12/2026 : durcissement avant mise en production
--  1. Champs sensibles du profil : la protection reconnaît aussi les rôles
--     préfixés de FAUCONDEV (faucon_<projet>_authenticated).
--  2. Vues en lecture seule, aucun accès anonyme aux données personnelles.
--  3. Fichiers : taille et types limités côté serveur.
--  4. Une photo référencée doit appartenir à celui qui la référence.
-- =====================================================================

-- ---------- 1. Champs sensibles ----------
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
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------- 2. Droits ----------
-- Une vue s'exécute avec les droits de son propriétaire : sans ceci, elle permet
-- d'écrire dans users et transactions en contournant la RLS.
revoke all on public.public_profiles, public.client_transactions, public.provider_transactions from anon, authenticated;
grant select on public.public_profiles, public.client_transactions, public.provider_transactions to authenticated;

revoke all on public.users, public.worker_portfolio, public.worker_categories, public.missions,
  public.proposals, public.chats, public.chat_messages, public.reviews, public.push_subscriptions,
  public.expenses_materials, public.transactions, public.loyalty_ledger, public.mission_loyalty,
  public.categories from anon;
grant select on public.categories to anon;

-- Aucune écriture directe : tout passe par les fonctions ou le serveur.
revoke insert, update, delete, truncate on public.transactions, public.loyalty_ledger,
  public.mission_loyalty, public.expenses_materials, public.proposals, public.chats from authenticated;
revoke update, delete, truncate on public.missions from authenticated;
revoke insert, delete, truncate on public.users from authenticated;

-- Fonctions métier : réservées aux comptes connectés.
revoke execute on function
  public.accept_mission(uuid), public.decline_mission(uuid), public.start_mission(uuid),
  public.validate_completion(uuid), public.dispute_completion(uuid), public.cancel_mission(uuid),
  public.submit_completion(uuid, numeric, jsonb), public.my_offers(), public.loyalty_balance(),
  public.use_loyalty_discount(uuid), public.mission_client_amounts(uuid)
  from public, anon;
grant execute on function
  public.accept_mission(uuid), public.decline_mission(uuid), public.start_mission(uuid),
  public.validate_completion(uuid), public.dispute_completion(uuid), public.cancel_mission(uuid),
  public.submit_completion(uuid, numeric, jsonb), public.my_offers(), public.loyalty_balance(),
  public.use_loyalty_discount(uuid), public.mission_client_amounts(uuid)
  to authenticated, service_role;

-- ---------- 3. Fichiers : 8 Mo, photos uniquement (pas de SVG) ----------
update storage.buckets
set file_size_limit = 8388608,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id in ('mission-photos', 'portfolio', 'material-receipts', 'chat-photos');

-- ---------- 4. Propriété des photos et champs de paiement ----------
create or replace function public.missions_guard_insert()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from unnest(coalesce(new.photo_paths, '{}')) p where p not like new.client_id::text || '/%') then
    raise exception 'Photo non autorisée';
  end if;
  if current_user ~ '(^|_)(authenticated|anon)$' then
    new.stripe_payment_intent_id := null;
    new.stripe_transfer_id       := null;
    new.authorized_amount_cents  := null;
  end if;
  return new;
end $$;
drop trigger if exists missions_guard_insert on public.missions;
create trigger missions_guard_insert before insert on public.missions
  for each row execute function public.missions_guard_insert();

create or replace function public.chat_messages_guard_photo()
returns trigger language plpgsql as $$
begin
  if new.photo_path is not null and new.photo_path not like new.sender_id::text || '/%' then
    raise exception 'Photo non autorisée';
  end if;
  return new;
end $$;
drop trigger if exists chat_messages_guard_photo on public.chat_messages;
create trigger chat_messages_guard_photo before insert on public.chat_messages
  for each row execute function public.chat_messages_guard_photo();

create or replace function public.worker_portfolio_guard_photo()
returns trigger language plpgsql as $$
begin
  if new.photo_path not like new.worker_id::text || '/%' then
    raise exception 'Photo non autorisée';
  end if;
  return new;
end $$;
drop trigger if exists worker_portfolio_guard_photo on public.worker_portfolio;
create trigger worker_portfolio_guard_photo before insert on public.worker_portfolio
  for each row execute function public.worker_portfolio_guard_photo();

-- ---------- 5. Sessions : reconnexion obligatoire après 30 jours ----------
create or replace function public.purge_old_sessions()
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  delete from auth.sessions where created_at < now() - interval '30 days';
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.purge_old_sessions() from public, anon, authenticated;
grant execute on function public.purge_old_sessions() to service_role;
