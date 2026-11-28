-- HarvestLens schema (no auth). Money in THB integers where practical;
-- prices may be numeric with 2 dp.

create extension if not exists "pgcrypto";

create table if not exists farmers (
  id text primary key,
  name text not null,
  name_en text,
  province text not null,
  household_size int not null default 1,
  cash_on_hand_thb int not null default 0,
  savings_thb int not null default 0,
  debt_thb int not null default 0
);

create table if not exists plots (
  id text primary key,
  farmer_id text not null references farmers(id),
  crop text not null check (crop in ('jasmine_rice', 'cassava', 'sugarcane', 'maize',
                                     'rubber', 'oil_palm', 'pineapple')),
  area_rai numeric not null,
  planted_on date not null,
  condition text not null check (condition in ('good', 'average', 'poor'))
);

-- Databases created before maize/rubber/oil_palm/pineapple were added keep the old
-- check (create table if not exists does not change it): replace it.
alter table plots drop constraint if exists plots_crop_check;
alter table plots add constraint plots_crop_check check (crop in (
  'jasmine_rice', 'cassava', 'sugarcane', 'maize', 'rubber', 'oil_palm', 'pineapple'));

create table if not exists assets (
  id text primary key,
  farmer_id text not null references farmers(id),
  type text not null check (type in ('land', 'equipment', 'livestock', 'crop')),
  name text not null,
  quantity numeric not null,
  unit_value_thb numeric not null,
  purchase_year int,
  useful_life_years int
);

create table if not exists transactions (
  id text primary key,
  farmer_id text not null references farmers(id),
  date date not null,
  kind text not null check (kind in ('income', 'expense')),
  category text not null,
  amount_thb int not null,
  recurring text not null default 'none'
    check (recurring in ('none', 'monthly', 'yearly'))
);

create table if not exists market_prices (
  crop text not null,
  date date not null,
  price_thb_per_kg numeric not null,
  primary key (crop, date)
);

create table if not exists buyers (
  id text primary key,
  name text not null,
  type text not null check (type in ('mill', 'middleman', 'cooperative')),
  distance_km numeric not null,
  offer_thb_per_kg numeric not null,
  crop text not null,
  commission_pct numeric not null default 0,
  fixed_fees_thb numeric not null default 0,
  quality_deduction_pct numeric not null default 0,
  days_to_payment int not null default 0
);

create table if not exists upcoming_expenses (
  id text primary key,
  farmer_id text not null references farmers(id),
  due_date date not null,
  label text not null,
  amount_thb int not null
);

create index if not exists idx_plots_farmer on plots(farmer_id);
create index if not exists idx_assets_farmer on assets(farmer_id);
create index if not exists idx_transactions_farmer_date on transactions(farmer_id, date);
create index if not exists idx_buyers_crop on buyers(crop);
create index if not exists idx_upcoming_farmer on upcoming_expenses(farmer_id);
