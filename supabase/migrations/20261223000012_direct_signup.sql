-- Inscription directe, sans code : le moteur retire lui-même le mot de passe et les sessions
-- posés par un tiers quand le vrai titulaire prouve son adresse. Ici, on coupe aussi les
-- notifications des appareils enregistrés avant cette preuve.
create or replace function public.drop_untrusted_devices()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.encrypted_password is not null and new.encrypted_password is null then
    delete from public.push_subscriptions where user_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_password_removed on auth.users;
create trigger on_auth_user_password_removed
  after update on auth.users
  for each row execute function public.drop_untrusted_devices();

revoke execute on function public.drop_untrusted_devices() from public, anon, authenticated;
