-- Contact form messages. Written and read only by the server with the
-- service role key. RLS is on with no policies, and anon and authenticated
-- have no table privileges, so no browser can read or write a row.

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null references auth.users (id) on delete cascade,
  name text null check (name is null or char_length(name) <= 100),
  email text not null check (char_length(email) between 3 and 320),
  topic text not null check (topic in ('bug', 'account', 'data', 'feedback', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'open', 'answered', 'closed', 'spam')),
  created_at timestamptz not null default now()
);

create index if not exists support_messages_created_idx on public.support_messages (created_at desc);
create index if not exists support_messages_user_idx on public.support_messages (user_id);

alter table public.support_messages enable row level security;
revoke all on table public.support_messages from anon, authenticated;
