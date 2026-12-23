-- Comptes par e-mail et mot de passe.
-- Une adresse jamais confirmée a pu être inscrite par quelqu'un d'autre, avec son propre mot de passe.
-- Quand le vrai titulaire arrive par Google, l'adresse devient confirmée : ce mot de passe est effacé.
create or replace function public.drop_unverified_password()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
     and coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
     and not (coalesce(old.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google') then
    new.encrypted_password := null;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_google_confirmed on auth.users;
create trigger on_auth_user_google_confirmed
  before update on auth.users
  for each row execute function public.drop_unverified_password();

revoke execute on function public.drop_unverified_password() from public, anon, authenticated;
