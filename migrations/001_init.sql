create table users (
  id text primary key,
  username text not null unique,
  password_hash text not null,
  credit integer not null default 100,
  available_cents integer not null default 10000,
  escrow_cents integer not null default 0,
  created_at timestamptz not null default now(),
  check (available_cents >= 0),
  check (escrow_cents >= 0)
);

create unique index users_username_lower_idx on users (lower(username));

create table sessions (
  token_hash text primary key,
  user_id text not null references users (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table tasks (
  id text primary key,
  poster_id text not null references users (id),
  title text not null,
  description text not null,
  reward_cents integer not null check (reward_cents > 0),
  status text not null check (status in ('open', 'accepted', 'drop_requested', 'completed', 'cancelled')),
  solver_id text references users (id),
  drop_refused boolean not null default false,
  chat_generation integer not null default 1,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  completed_at timestamptz
);

create index tasks_poster_idx on tasks (poster_id, created_at);
create index tasks_solver_idx on tasks (solver_id, created_at);
create index tasks_status_idx on tasks (status, created_at);

create table task_messages (
  id text primary key,
  task_id text not null references tasks (id),
  generation integer not null,
  sender_id text not null references users (id),
  body text not null,
  created_at timestamptz not null default now()
);

create index task_messages_thread_idx on task_messages (task_id, generation, created_at);

create table items (
  id text primary key,
  owner_id text not null references users (id),
  title text not null,
  description text not null,
  declared_value_cents integer not null check (declared_value_cents > 0),
  status text not null check (status in ('listed', 'exchanged')),
  created_at timestamptz not null default now()
);

create index items_owner_idx on items (owner_id, created_at);
create index items_status_idx on items (status, created_at);

create table item_wants (
  item_id text not null references items (id),
  position integer not null,
  label text not null,
  primary key (item_id, position)
);

create table exchange_threads (
  id text primary key,
  item_low_id text not null references items (id),
  item_high_id text not null references items (id),
  opened_by text not null references users (id),
  low_confirmed boolean not null default false,
  high_confirmed boolean not null default false,
  status text not null check (status in ('open', 'completed', 'closed')),
  created_at timestamptz not null default now(),
  unique (item_low_id, item_high_id),
  check (item_low_id < item_high_id)
);

create index exchange_threads_low_idx on exchange_threads (item_low_id);
create index exchange_threads_high_idx on exchange_threads (item_high_id);

create table exchange_messages (
  id text primary key,
  thread_id text not null references exchange_threads (id),
  sender_id text not null references users (id),
  body text not null,
  created_at timestamptz not null default now()
);

create index exchange_messages_thread_idx on exchange_messages (thread_id, created_at);

create table ledger (
  id text primary key,
  user_id text not null references users (id),
  entry_type text not null check (entry_type in ('escrow', 'reward', 'fee', 'exchange_fee', 'withdrawal')),
  amount_cents integer not null,
  available_delta integer not null,
  escrow_delta integer not null,
  available_after integer not null,
  escrow_after integer not null,
  ref_type text not null,
  ref_id text,
  note text not null,
  created_at timestamptz not null default now()
);

create index ledger_user_idx on ledger (user_id, created_at);

create table withdrawals (
  id text primary key,
  user_id text not null references users (id),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default '已提交' check (status = '已提交'),
  created_at timestamptz not null default now()
);

create index withdrawals_user_idx on withdrawals (user_id, created_at);

-- assessed_user_id is who was charged. The fee is never credited to a user.
create table platform_fees (
  id text primary key,
  source_type text not null check (source_type in ('task', 'exchange')),
  source_id text not null,
  assessed_user_id text references users (id),
  amount_cents integer not null check (amount_cents >= 0),
  created_at timestamptz not null default now()
);
