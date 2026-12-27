-- お問い合わせの送信回数の制限。
-- IP とメールアドレスはそのまま残さず、ハッシュだけを 1 日置く

create table public.contact_sends (
  id bigint generated always as identity primary key,
  -- 接続元（IP のハッシュ）
  client_key text not null,
  -- 自動返信の宛先（メールアドレスのハッシュ）
  email_key text not null,
  -- 自動返信を送ることにしたか
  replied boolean not null,
  created_at timestamptz not null default now()
);

create index contact_sends_created_at_idx on public.contact_sends (created_at);

alter table public.contact_sends enable row level security;

-- 送ってよいかを確かめ、送るなら 1 件記録する。
--   reply    … お店へ送り、自動返信もする
--   no_reply … お店へだけ送る（同じ宛先への自動返信が 1 日の上限に達した）
--   limited  … 送らない（同じ接続元からの送信が 1 時間の上限に達した）
create function public.take_contact_slot(
  p_client_key text,
  p_email_key text,
  p_max_per_client integer default 5,
  p_max_replies integer default 3
)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_reply boolean;
begin
  -- 同時に届いた分も数え漏らさないよう、1 件ずつ通す
  perform pg_advisory_xact_lock(hashtextextended('contact_sends', 0));

  delete from public.contact_sends where created_at < now() - interval '1 day';

  if (
    select count(*) from public.contact_sends
     where client_key = p_client_key and created_at > now() - interval '1 hour'
  ) >= p_max_per_client then
    return 'limited';
  end if;

  v_reply := (
    select count(*) from public.contact_sends where email_key = p_email_key and replied
  ) < p_max_replies;

  insert into public.contact_sends (client_key, email_key, replied) values (p_client_key, p_email_key, v_reply);

  return case when v_reply then 'reply' else 'no_reply' end;
end;
$$;

revoke all on table public.contact_sends from anon, authenticated;
revoke execute on function public.take_contact_slot(text, text, integer, integer) from public, anon, authenticated;
grant select, insert, delete on table public.contact_sends to service_role;
grant execute on function public.take_contact_slot(text, text, integer, integer) to service_role;
