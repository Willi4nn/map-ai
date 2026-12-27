create schema if not exists private;
--> statement-breakpoint
grant usage on schema private to authenticated;
--> statement-breakpoint
-- Verdadeiro se a sessão já passou pelo MFA ou se a conta não tem MFA ativo.
create function private.mfa_satisfied() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      );
$$;
--> statement-breakpoint
-- Conta um uso na janela atual. Devolve false quando o limite acabou.
create function private.consume_quota(p_bucket text, p_max integer, p_window interval)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_used integer;
begin
  if auth.uid() is null then
    raise exception 'sem usuario na sessao' using errcode = '28000';
  end if;

  insert into public.usage_windows as u (user_id, bucket, window_start, used)
  values (auth.uid(), p_bucket, date_bin(p_window, now(), timestamptz '2000-01-01 00:00:00+00'), 1)
  on conflict (user_id, bucket, window_start)
    do update set used = u.used + 1 where u.used < p_max
  returning u.used into v_used;

  return v_used is not null and v_used <= p_max;
end;
$$;
--> statement-breakpoint
-- Apaga a própria conta; mapas, galhos e contadores vão junto por cascata.
create function private.delete_own_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid() and private.mfa_satisfied();
$$;
--> statement-breakpoint
revoke execute on all functions in schema private from public, anon;
--> statement-breakpoint
grant execute on all functions in schema private to authenticated;
