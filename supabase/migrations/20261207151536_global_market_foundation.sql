-- ChromeChart global market foundation.
-- Exchange-neutral reference catalogue. Seed exchange rows are not proof of live-data coverage.
create extension if not exists pgcrypto;

create table if not exists public.market_exchanges (
  mic text primary key check (mic ~ '^[A-Z0-9]{4}$'),
  name text not null,
  country_code char(2) not null,
  region text not null,
  timezone text not null,
  currency char(3) not null,
  delayed_data_minutes integer check (delayed_data_minutes is null or delayed_data_minutes >= 0),
  active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.market_exchanges
  (mic,name,country_code,region,timezone,currency,delayed_data_minutes)
values
  ('XNAS','Nasdaq Stock Market','US','North America','America/New_York','USD',null),
  ('XNYS','New York Stock Exchange','US','North America','America/New_York','USD',null),
  ('XASE','NYSE American','US','North America','America/New_York','USD',null),
  ('ARCX','NYSE Arca','US','North America','America/New_York','USD',null),
  ('XTSE','Toronto Stock Exchange','CA','North America','America/Toronto','CAD',null),
  ('XTSX','TSX Venture Exchange','CA','North America','America/Toronto','CAD',null),
  ('XLON','London Stock Exchange','GB','Europe','Europe/London','GBP',null),
  ('XPAR','Euronext Paris','FR','Europe','Europe/Paris','EUR',null),
  ('XAMS','Euronext Amsterdam','NL','Europe','Europe/Amsterdam','EUR',null),
  ('XETR','Xetra','DE','Europe','Europe/Berlin','EUR',null),
  ('XSWX','SIX Swiss Exchange','CH','Europe','Europe/Zurich','CHF',null),
  ('XTKS','Tokyo Stock Exchange','JP','Asia Pacific','Asia/Tokyo','JPY',null),
  ('XHKG','Hong Kong Stock Exchange','HK','Asia Pacific','Asia/Hong_Kong','HKD',null),
  ('XASX','Australian Securities Exchange','AU','Asia Pacific','Australia/Sydney','AUD',null),
  ('XSES','Singapore Exchange','SG','Asia Pacific','Asia/Singapore','SGD',null),
  ('XBOM','BSE India','IN','Asia Pacific','Asia/Kolkata','INR',null),
  ('XNSE','National Stock Exchange of India','IN','Asia Pacific','Asia/Kolkata','INR',null),
  ('XBRA','B3 Brazil','BR','South America','America/Sao_Paulo','BRL',null),
  ('XJSE','Johannesburg Stock Exchange','ZA','Africa','Africa/Johannesburg','ZAR',null)
on conflict (mic) do update set
  name=excluded.name,country_code=excluded.country_code,region=excluded.region,
  timezone=excluded.timezone,currency=excluded.currency,
  delayed_data_minutes=excluded.delayed_data_minutes,updated_at=now();

create table if not exists public.global_market_instruments (
  id uuid primary key default gen_random_uuid(),
  exchange_mic text not null references public.market_exchanges(mic),
  symbol text not null,
  display_name text not null,
  asset_class text not null default 'EQUITY'
    check (asset_class in ('EQUITY','ETF','ADR','REIT','FUND','PREFERRED','WARRANT','OTHER')),
  currency char(3) not null,
  isin text,
  provider_symbol text,
  active boolean not null default true,
  source text not null,
  source_as_of timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(exchange_mic,symbol)
);
create index if not exists global_market_instruments_exchange_type_idx
  on public.global_market_instruments(exchange_mic,asset_class,active);
create index if not exists global_market_instruments_search_idx
  on public.global_market_instruments using gin
  (to_tsvector('simple',coalesce(symbol,'') || ' ' || coalesce(display_name,'') || ' ' || coalesce(isin,'')));

create table if not exists public.global_market_indices (
  id uuid primary key default gen_random_uuid(),
  exchange_mic text not null references public.market_exchanges(mic),
  symbol text not null,
  display_name text not null,
  category text not null default 'BROAD MARKET',
  currency char(3) not null,
  provider_symbol text,
  active boolean not null default true,
  source text not null,
  source_as_of timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(exchange_mic,symbol)
);
create index if not exists global_market_indices_exchange_idx
  on public.global_market_indices(exchange_mic,active);

create table if not exists public.global_instrument_identifiers (
  id uuid primary key default gen_random_uuid(),
  instrument_id uuid not null references public.global_market_instruments(id) on delete cascade,
  identifier_type text not null check (identifier_type in ('ISIN','CUSIP','SEDOL','FIGI','LEI','PROVIDER_ID','LOCAL_CODE')),
  identifier_value text not null,
  source text not null,
  created_at timestamptz not null default now(),
  unique(identifier_type,identifier_value,instrument_id)
);
create index if not exists global_instrument_identifiers_lookup_idx
  on public.global_instrument_identifiers(identifier_type,identifier_value);

create table if not exists public.global_catalog_sync_runs (
  id uuid primary key default gen_random_uuid(),
  exchange_mic text references public.market_exchanges(mic),
  source text not null,
  source_as_of timestamptz,
  imported_count integer not null default 0,
  rejected_count integer not null default 0,
  status text not null check (status in ('running','success','partial','failed')),
  details jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.market_exchanges enable row level security;
alter table public.global_market_instruments enable row level security;
alter table public.global_market_indices enable row level security;
alter table public.global_instrument_identifiers enable row level security;
alter table public.global_catalog_sync_runs enable row level security;

drop policy if exists "Public can read active market exchanges" on public.market_exchanges;
create policy "Public can read active market exchanges" on public.market_exchanges
  for select to anon,authenticated using (active=true);
drop policy if exists "Public can read active global instruments" on public.global_market_instruments;
create policy "Public can read active global instruments" on public.global_market_instruments
  for select to anon,authenticated using (active=true);
drop policy if exists "Public can read active global indices" on public.global_market_indices;
create policy "Public can read active global indices" on public.global_market_indices
  for select to anon,authenticated using (active=true);
drop policy if exists "Public can read global instrument identifiers" on public.global_instrument_identifiers;
create policy "Public can read global instrument identifiers" on public.global_instrument_identifiers
  for select to anon,authenticated using (exists (
    select 1 from public.global_market_instruments i
    where i.id=instrument_id and i.active=true
  ));

-- Supabase Data API exposure now requires explicit grants. Public catalogue reads
-- are constrained by the RLS policies above; writes remain server-side only.
grant select on public.market_exchanges,
  public.global_market_instruments,
  public.global_market_indices,
  public.global_instrument_identifiers
to anon, authenticated;

grant select on public.market_exchanges to service_role;
grant select, insert, update on public.global_market_instruments to service_role;
grant select, insert, update on public.global_market_indices to service_role;
grant select, insert on public.global_instrument_identifiers to service_role;
grant select, insert, update on public.global_catalog_sync_runs to service_role;

comment on table public.market_exchanges is 'MIC-based global exchange reference catalogue. Seed rows are supported-market metadata, not proof of live data coverage.';
comment on table public.global_market_instruments is 'Global instrument master populated only from authorized reference-data sources.';
comment on table public.global_market_indices is 'Global index master populated only from authorized reference-data sources.';
comment on table public.global_catalog_sync_runs is 'Audit trail for authorized global reference-catalogue imports.';
