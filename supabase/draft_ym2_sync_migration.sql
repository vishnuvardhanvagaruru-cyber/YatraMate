-- ============================================================================
-- DRAFT ADDITIVE SUPABASE MIGRATION FOR REVIEW ONLY
-- DO NOT RUN AUTOMATICALLY — apply only after reviewing table definitions,
-- RLS policies, grants, and client import/sync code.
--
-- Scope:
--   Adds cross-device sync tables for:
--     1. public.ym2_travel_preferences     (LocalTravelPreferences)
--     2. public.ym2_trip_expenses          (CustomExpense)
--     3. public.ym2_booking_records        (UserBookingRecord)
--     4. public.ym2_guide_contacts         (UserGuideContact)
--     5. public.ym2_safety_state           (checklist IDs per user)
--     6. public.ym2_personal_safety_contacts (PersonalSafetyContact rows)
--
-- Existing tables left untouched:
--   public.ym2_profiles, public.ym2_trips, public.ym2_saved_places
--
-- Atomicity & Reruns:
--   Wrapped in BEGIN / COMMIT so all DDL, triggers, grants, and policies
--   succeed or roll back together. Statements use IF NOT EXISTS,
--   CREATE OR REPLACE FUNCTION, and DROP ... IF EXISTS before recreating
--   triggers/policies so rerunning this script is safe and idempotent.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- Shared trigger function to maintain updated_at on every UPDATE
-- ----------------------------------------------------------------------------
create or replace function public.ym2_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.ym2_set_updated_at() from public, anon;

-- ----------------------------------------------------------------------------
-- 1. Travel preferences (matches src/types/travel.ts -> LocalTravelPreferences)
-- ----------------------------------------------------------------------------
create table if not exists public.ym2_travel_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  travel_style text not null default 'Balanced'
    check (travel_style in ('Relaxed', 'Balanced', 'Packed')),
  budget_preference text not null default 'Mid-Range'
    check (budget_preference in ('Budget', 'Mid-Range', 'Comfort')),
  food_preference text not null default 'No Preference'
    check (food_preference in ('Vegetarian', 'Vegan-Friendly', 'Local Mix', 'No Preference')),
  interests text[] not null default '{}'
    check (cardinality(interests) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ym2_travel_preferences_updated_at
  on public.ym2_travel_preferences;
create trigger trg_ym2_travel_preferences_updated_at
  before update on public.ym2_travel_preferences
  for each row
  execute function public.ym2_set_updated_at();

alter table public.ym2_travel_preferences enable row level security;

revoke all on table public.ym2_travel_preferences from public, anon, authenticated;
grant select, insert, update, delete on table public.ym2_travel_preferences to authenticated;

drop policy if exists "ym2_travel_preferences_select_own" on public.ym2_travel_preferences;
create policy "ym2_travel_preferences_select_own"
  on public.ym2_travel_preferences
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ym2_travel_preferences_insert_own" on public.ym2_travel_preferences;
create policy "ym2_travel_preferences_insert_own"
  on public.ym2_travel_preferences
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "ym2_travel_preferences_update_own" on public.ym2_travel_preferences;
create policy "ym2_travel_preferences_update_own"
  on public.ym2_travel_preferences
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "ym2_travel_preferences_delete_own" on public.ym2_travel_preferences;
create policy "ym2_travel_preferences_delete_own"
  on public.ym2_travel_preferences
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 2. Personal trip expenses (matches src/types/travel.ts -> CustomExpense)
--    Note: Uses PlaceCategory values matching BudgetView.tsx, `note` (singular),
--    and required uuid `trip_id` linked to an owned public.ym2_trips row.
-- ----------------------------------------------------------------------------
create table if not exists public.ym2_trip_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_id uuid not null references public.ym2_trips (id) on delete cascade,
  title text not null
    check (char_length(btrim(title)) between 1 and 160),
  category text not null
    check (category in ('attraction', 'food', 'hotel', 'temple', 'transport', 'shopping')),
  amount_inr numeric(12, 2) not null
    check (amount_inr > 0),
  note text not null default ''
    check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ym2_trip_expenses_user_trip_idx
  on public.ym2_trip_expenses (user_id, trip_id, created_at desc);

drop trigger if exists trg_ym2_trip_expenses_updated_at
  on public.ym2_trip_expenses;
create trigger trg_ym2_trip_expenses_updated_at
  before update on public.ym2_trip_expenses
  for each row
  execute function public.ym2_set_updated_at();

alter table public.ym2_trip_expenses enable row level security;

revoke all on table public.ym2_trip_expenses from public, anon, authenticated;
grant select, insert, update, delete on table public.ym2_trip_expenses to authenticated;

drop policy if exists "ym2_trip_expenses_select_own" on public.ym2_trip_expenses;
create policy "ym2_trip_expenses_select_own"
  on public.ym2_trip_expenses
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ym2_trip_expenses_insert_own" on public.ym2_trip_expenses;
create policy "ym2_trip_expenses_insert_own"
  on public.ym2_trip_expenses
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.ym2_trips t
      where t.id = trip_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "ym2_trip_expenses_update_own" on public.ym2_trip_expenses;
create policy "ym2_trip_expenses_update_own"
  on public.ym2_trip_expenses
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.ym2_trips t
      where t.id = trip_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "ym2_trip_expenses_delete_own" on public.ym2_trip_expenses;
create policy "ym2_trip_expenses_delete_own"
  on public.ym2_trip_expenses
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. Personal travel booking & transit notes (UserBookingRecord)
--    Sensitive fields: reference_code (PNRs/confirmations), notes.
--    trip_id is optional; if a linked trip is deleted, trip_id becomes NULL.
-- ----------------------------------------------------------------------------
create table if not exists public.ym2_booking_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_id uuid references public.ym2_trips (id) on delete set null,
  record_type text not null
    check (record_type in ('bus', 'train', 'flight', 'stay', 'other')),
  title text not null
    check (char_length(btrim(title)) between 1 and 200),
  provider_name text not null default ''
    check (char_length(provider_name) <= 160),
  reference_code text not null default ''
    check (char_length(reference_code) <= 120),
  from_city text not null default ''
    check (char_length(from_city) <= 120),
  to_city text not null default ''
    check (char_length(to_city) <= 120),
  event_date date not null,
  travelers integer not null default 1
    check (travelers between 1 and 20),
  amount_inr numeric(12, 2) not null default 0
    check (amount_inr >= 0),
  notes text not null default ''
    check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ym2_booking_records_user_date_idx
  on public.ym2_booking_records (user_id, event_date asc);

drop trigger if exists trg_ym2_booking_records_updated_at
  on public.ym2_booking_records;
create trigger trg_ym2_booking_records_updated_at
  before update on public.ym2_booking_records
  for each row
  execute function public.ym2_set_updated_at();

alter table public.ym2_booking_records enable row level security;

revoke all on table public.ym2_booking_records from public, anon, authenticated;
grant select, insert, update, delete on table public.ym2_booking_records to authenticated;

drop policy if exists "ym2_booking_records_select_own" on public.ym2_booking_records;
create policy "ym2_booking_records_select_own"
  on public.ym2_booking_records
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ym2_booking_records_insert_own" on public.ym2_booking_records;
create policy "ym2_booking_records_insert_own"
  on public.ym2_booking_records
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      trip_id is null
      or exists (
        select 1
        from public.ym2_trips t
        where t.id = trip_id
          and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "ym2_booking_records_update_own" on public.ym2_booking_records;
create policy "ym2_booking_records_update_own"
  on public.ym2_booking_records
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      trip_id is null
      or exists (
        select 1
        from public.ym2_trips t
        where t.id = trip_id
          and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "ym2_booking_records_delete_own" on public.ym2_booking_records;
create policy "ym2_booking_records_delete_own"
  on public.ym2_booking_records
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. Personal guide & local host contacts (UserGuideContact)
--    trip_id is optional; if a linked trip is deleted, trip_id becomes NULL.
-- ----------------------------------------------------------------------------
create table if not exists public.ym2_guide_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_id uuid references public.ym2_trips (id) on delete set null,
  name text not null
    check (char_length(btrim(name)) between 1 and 160),
  destination text not null
    check (char_length(btrim(destination)) between 1 and 160),
  contact_info text not null default ''
    check (char_length(contact_info) <= 240),
  languages text not null default ''
    check (char_length(languages) <= 160),
  notes text not null default ''
    check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ym2_guide_contacts_user_created_idx
  on public.ym2_guide_contacts (user_id, created_at desc);

drop trigger if exists trg_ym2_guide_contacts_updated_at
  on public.ym2_guide_contacts;
create trigger trg_ym2_guide_contacts_updated_at
  before update on public.ym2_guide_contacts
  for each row
  execute function public.ym2_set_updated_at();

alter table public.ym2_guide_contacts enable row level security;

revoke all on table public.ym2_guide_contacts from public, anon, authenticated;
grant select, insert, update, delete on table public.ym2_guide_contacts to authenticated;

drop policy if exists "ym2_guide_contacts_select_own" on public.ym2_guide_contacts;
create policy "ym2_guide_contacts_select_own"
  on public.ym2_guide_contacts
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ym2_guide_contacts_insert_own" on public.ym2_guide_contacts;
create policy "ym2_guide_contacts_insert_own"
  on public.ym2_guide_contacts
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      trip_id is null
      or exists (
        select 1
        from public.ym2_trips t
        where t.id = trip_id
          and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "ym2_guide_contacts_update_own" on public.ym2_guide_contacts;
create policy "ym2_guide_contacts_update_own"
  on public.ym2_guide_contacts
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      trip_id is null
      or exists (
        select 1
        from public.ym2_trips t
        where t.id = trip_id
          and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "ym2_guide_contacts_delete_own" on public.ym2_guide_contacts;
create policy "ym2_guide_contacts_delete_own"
  on public.ym2_guide_contacts
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. Safety checklist state (one row per authenticated user)
-- ----------------------------------------------------------------------------
create table if not exists public.ym2_safety_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  checklist_ids text[] not null default '{"chk-id"}'
    check (cardinality(checklist_ids) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ym2_safety_state_updated_at
  on public.ym2_safety_state;
create trigger trg_ym2_safety_state_updated_at
  before update on public.ym2_safety_state
  for each row
  execute function public.ym2_set_updated_at();

alter table public.ym2_safety_state enable row level security;

revoke all on table public.ym2_safety_state from public, anon, authenticated;
grant select, insert, update, delete on table public.ym2_safety_state to authenticated;

drop policy if exists "ym2_safety_state_select_own" on public.ym2_safety_state;
create policy "ym2_safety_state_select_own"
  on public.ym2_safety_state
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ym2_safety_state_insert_own" on public.ym2_safety_state;
create policy "ym2_safety_state_insert_own"
  on public.ym2_safety_state
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "ym2_safety_state_update_own" on public.ym2_safety_state;
create policy "ym2_safety_state_update_own"
  on public.ym2_safety_state
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "ym2_safety_state_delete_own" on public.ym2_safety_state;
create policy "ym2_safety_state_delete_own"
  on public.ym2_safety_state
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. Personal emergency contacts (PersonalSafetyContact)
--    Sensitive PII: stored per row instead of a monolithic jsonb array so
--    field constraints apply cleanly and multi-device edits do not overwrite
--    unrelated contacts.
-- ----------------------------------------------------------------------------
create table if not exists public.ym2_personal_safety_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null
    check (char_length(btrim(label)) between 1 and 120),
  contact_detail text not null
    check (char_length(btrim(contact_detail)) between 1 and 200),
  note text not null default ''
    check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ym2_personal_safety_contacts_user_created_idx
  on public.ym2_personal_safety_contacts (user_id, created_at desc);

drop trigger if exists trg_ym2_personal_safety_contacts_updated_at
  on public.ym2_personal_safety_contacts;
create trigger trg_ym2_personal_safety_contacts_updated_at
  before update on public.ym2_personal_safety_contacts
  for each row
  execute function public.ym2_set_updated_at();

alter table public.ym2_personal_safety_contacts enable row level security;

revoke all on table public.ym2_personal_safety_contacts from public, anon, authenticated;
grant select, insert, update, delete on table public.ym2_personal_safety_contacts to authenticated;

drop policy if exists "ym2_personal_safety_contacts_select_own" on public.ym2_personal_safety_contacts;
create policy "ym2_personal_safety_contacts_select_own"
  on public.ym2_personal_safety_contacts
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ym2_personal_safety_contacts_insert_own" on public.ym2_personal_safety_contacts;
create policy "ym2_personal_safety_contacts_insert_own"
  on public.ym2_personal_safety_contacts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "ym2_personal_safety_contacts_update_own" on public.ym2_personal_safety_contacts;
create policy "ym2_personal_safety_contacts_update_own"
  on public.ym2_personal_safety_contacts
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "ym2_personal_safety_contacts_delete_own" on public.ym2_personal_safety_contacts;
create policy "ym2_personal_safety_contacts_delete_own"
  on public.ym2_personal_safety_contacts
  for delete
  to authenticated
  using (auth.uid() = user_id);

commit;
