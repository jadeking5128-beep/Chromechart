-- ChromeChart market catalogue and user workspace schema
-- Market reference data is populated only from authorized exchange/vendor files.
create extension if not exists pgcrypto;

create table if not exists public.market_instruments (
  id uuid primary key default gen_random_uuid(),
  exchange text not null check (exchange in ('NSE','BSE')),
  symbol text not null,
  display_name text not null,
  instrument_type text not null default 'EQUITY' check (instrument_type in ('EQUITY','ETF','INDEX','DEBT','REIT','INVIT','PREFERENCE','WARRANT','OTHER')),
  series text not null default '',
  isin text,
  scrip_code text,
  chart_symbol text,
  currency text not null default 'INR',
  active boolean not null default true,
  source text not null,
  source_as_of date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (exchange, symbol, series)
);
create index if not exists market_instruments_search_idx on public.market_instruments using gin (
  to_tsvector('simple', coalesce(symbol,'') || ' ' || coalesce(display_name,'') || ' ' || coalesce(isin,''))
);
create index if not exists market_instruments_exchange_type_idx on public.market_instruments(exchange,instrument_type,active);
create index if not exists market_instruments_isin_idx on public.market_instruments(isin) where isin is not null;

create table if not exists public.market_indices (
  id uuid primary key default gen_random_uuid(),
  exchange text not null check (exchange in ('NSE','BSE')),
  symbol text not null,
  display_name text not null,
  category text not null default 'BROAD MARKET',
  chart_symbol text,
  currency text not null default 'INR',
  source text not null default 'curated_reference',
  source_as_of date,
  active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(exchange,symbol)
);
create index if not exists market_indices_search_idx on public.market_indices using gin (
  to_tsvector('simple', coalesce(symbol,'') || ' ' || coalesce(display_name,'') || ' ' || coalesce(category,''))
);

create table if not exists public.user_watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'My Watchlist',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_watchlists_owner_idx on public.user_watchlists(user_id);

create table if not exists public.user_watchlist_items (
  id uuid primary key default gen_random_uuid(),
  watchlist_id uuid not null references public.user_watchlists(id) on delete cascade,
  exchange text not null check (exchange in ('NSE','BSE','CRYPTO')),
  symbol text not null,
  display_name text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique(watchlist_id,exchange,symbol)
);

create table if not exists public.saved_chart_layouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  instrument_exchange text,
  instrument_symbol text,
  timeframe text not null default '1d',
  layout jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saved_chart_layouts_owner_idx on public.saved_chart_layouts(user_id);

create table if not exists public.catalog_sync_runs (
  id uuid primary key default gen_random_uuid(),
  exchange text not null check (exchange in ('NSE','BSE')),
  source text not null,
  source_as_of date,
  imported_count integer not null default 0,
  rejected_count integer not null default 0,
  status text not null check (status in ('running','success','partial','failed')),
  details jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.market_instruments enable row level security;
alter table public.market_indices enable row level security;
alter table public.user_watchlists enable row level security;
alter table public.user_watchlist_items enable row level security;
alter table public.saved_chart_layouts enable row level security;
alter table public.catalog_sync_runs enable row level security;

drop policy if exists "Public can read active market instruments" on public.market_instruments;
create policy "Public can read active market instruments" on public.market_instruments for select to anon, authenticated using (active = true);
drop policy if exists "Public can read active market indices" on public.market_indices;
create policy "Public can read active market indices" on public.market_indices for select to anon, authenticated using (active = true);

drop policy if exists "Users manage own watchlists" on public.user_watchlists;
create policy "Users manage own watchlists" on public.user_watchlists for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage items in own watchlists" on public.user_watchlist_items;
create policy "Users manage items in own watchlists" on public.user_watchlist_items for all to authenticated
using (exists(select 1 from public.user_watchlists w where w.id = watchlist_id and w.user_id = auth.uid()))
with check (exists(select 1 from public.user_watchlists w where w.id = watchlist_id and w.user_id = auth.uid()));
drop policy if exists "Users manage own chart layouts" on public.saved_chart_layouts;
create policy "Users manage own chart layouts" on public.saved_chart_layouts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Service role reads sync runs" on public.catalog_sync_runs;
create policy "Service role reads sync runs" on public.catalog_sync_runs for select to service_role using (true);

grant select on public.market_instruments, public.market_indices to anon, authenticated;
grant all on public.market_instruments, public.market_indices, public.catalog_sync_runs to service_role;
grant all on public.user_watchlists, public.user_watchlist_items, public.saved_chart_layouts to authenticated;

insert into public.market_indices(exchange,symbol,display_name,category,chart_symbol,source,source_as_of) values
('NSE','NIFTY50','NIFTY 50','BROAD MARKET','^NSEI','curated_reference','2026-12-07'),
('NSE','BANKNIFTY','NIFTY BANK','BANKING','^NSEBANK','curated_reference','2026-12-07'),
('NSE','NIFTYNEXT50','NIFTY NEXT 50','BROAD MARKET',null,'curated_reference','2026-12-07'),
('NSE','NIFTY100','NIFTY 100','BROAD MARKET','^CNX100','curated_reference','2026-12-07'),
('NSE','NIFTY200','NIFTY 200','BROAD MARKET','^CNX200','curated_reference','2026-12-07'),
('NSE','NIFTY500','NIFTY 500','BROAD MARKET','^CRSLDX','curated_reference','2026-12-07'),
('NSE','FINNIFTY','NIFTY FINANCIAL SERVICES','FINANCIAL SERVICES','^CNXFINANCE','curated_reference','2026-12-07'),
('NSE','NIFTYIT','NIFTY IT','INFORMATION TECHNOLOGY','^CNXIT','curated_reference','2026-12-07'),
('NSE','NIFTYAUTO','NIFTY AUTO','AUTOMOBILE','^CNXAUTO','curated_reference','2026-12-07'),
('NSE','NIFTYPHARMA','NIFTY PHARMA','PHARMACEUTICALS','^CNXPHARMA','curated_reference','2026-12-07'),
('NSE','NIFTYFMCG','NIFTY FMCG','FMCG','^CNXFMCG','curated_reference','2026-12-07'),
('NSE','NIFTYMETAL','NIFTY METAL','METALS','^CNXMETAL','curated_reference','2026-12-07'),
('NSE','NIFTYREALTY','NIFTY REALTY','REAL ESTATE','^CNXREALTY','curated_reference','2026-12-07'),
('NSE','NIFTYENERGY','NIFTY ENERGY','ENERGY',null,'curated_reference','2026-12-07'),
('NSE','NIFTYMEDIA','NIFTY MEDIA','MEDIA',null,'curated_reference','2026-12-07'),
('BSE','SENSEX','S&P BSE SENSEX','BROAD MARKET','^BSESN','curated_reference','2026-12-07'),
('BSE','BSE100','S&P BSE 100','BROAD MARKET',null,'curated_reference','2026-12-07'),
('BSE','BSE200','S&P BSE 200','BROAD MARKET',null,'curated_reference','2026-12-07'),
('BSE','BSE500','S&P BSE 500','BROAD MARKET',null,'curated_reference','2026-12-07'),
('BSE','BSEMIDCAP','S&P BSE MIDCAP','MID CAP',null,'curated_reference','2026-12-07'),
('BSE','BSESMALLCAP','S&P BSE SMALLCAP','SMALL CAP',null,'curated_reference','2026-12-07')
on conflict(exchange,symbol) do update set display_name=excluded.display_name,category=excluded.category,chart_symbol=excluded.chart_symbol,updated_at=now();

insert into public.market_instruments(symbol,display_name,exchange,instrument_type,series,chart_symbol,currency,source,source_as_of,active)
values
('RELIANCE','Reliance Industries','NSE','EQUITY','EQ','RELIANCE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TCS','Tata Consultancy Services','NSE','EQUITY','EQ','TCS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HDFCBANK','HDFC Bank','NSE','EQUITY','EQ','HDFCBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ICICIBANK','ICICI Bank','NSE','EQUITY','EQ','ICICIBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('INFY','Infosys','NSE','EQUITY','EQ','INFY.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BHARTIARTL','Bharti Airtel','NSE','EQUITY','EQ','BHARTIARTL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SBIN','State Bank of India','NSE','EQUITY','EQ','SBIN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ITC','ITC','NSE','EQUITY','EQ','ITC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('LT','Larsen & Toubro','NSE','EQUITY','EQ','LT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('AXISBANK','Axis Bank','NSE','EQUITY','EQ','AXISBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KOTAKBANK','Kotak Mahindra Bank','NSE','EQUITY','EQ','KOTAKBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HINDUNILVR','Hindustan Unilever','NSE','EQUITY','EQ','HINDUNILVR.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BAJFINANCE','Bajaj Finance','NSE','EQUITY','EQ','BAJFINANCE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BAJAJFINSV','Bajaj Finserv','NSE','EQUITY','EQ','BAJAJFINSV.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MARUTI','Maruti Suzuki','NSE','EQUITY','EQ','MARUTI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('M&M','Mahindra & Mahindra','NSE','EQUITY','EQ','M&M.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SUNPHARMA','Sun Pharma','NSE','EQUITY','EQ','SUNPHARMA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TATAMOTORS','Tata Motors','NSE','EQUITY','EQ','TATAMOTORS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TATASTEEL','Tata Steel','NSE','EQUITY','EQ','TATASTEEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HCLTECH','HCL Technologies','NSE','EQUITY','EQ','HCLTECH.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('WIPRO','Wipro','NSE','EQUITY','EQ','WIPRO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NTPC','NTPC','NSE','EQUITY','EQ','NTPC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('POWERGRID','Power Grid','NSE','EQUITY','EQ','POWERGRID.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ONGC','ONGC','NSE','EQUITY','EQ','ONGC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('COALINDIA','Coal India','NSE','EQUITY','EQ','COALINDIA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ADANIENT','Adani Enterprises','NSE','EQUITY','EQ','ADANIENT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ADANIPORTS','Adani Ports','NSE','EQUITY','EQ','ADANIPORTS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ADANIGREEN','Adani Green Energy','NSE','EQUITY','EQ','ADANIGREEN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ADANIPOWER','Adani Power','NSE','EQUITY','EQ','ADANIPOWER.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BEL','Bharat Electronics','NSE','EQUITY','EQ','BEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HAL','Hindustan Aeronautics','NSE','EQUITY','EQ','HAL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DLF','DLF','NSE','EQUITY','EQ','DLF.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DMART','Avenue Supermarts','NSE','EQUITY','EQ','DMART.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ULTRACEMCO','UltraTech Cement','NSE','EQUITY','EQ','ULTRACEMCO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('JSWSTEEL','JSW Steel','NSE','EQUITY','EQ','JSWSTEEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HINDALCO','Hindalco','NSE','EQUITY','EQ','HINDALCO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('VEDL','Vedanta','NSE','EQUITY','EQ','VEDL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PIDILITIND','Pidilite','NSE','EQUITY','EQ','PIDILITIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ASIANPAINT','Asian Paints','NSE','EQUITY','EQ','ASIANPAINT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TITAN','Titan','NSE','EQUITY','EQ','TITAN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TRENT','Trent','NSE','EQUITY','EQ','TRENT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('EICHERMOT','Eicher Motors','NSE','EQUITY','EQ','EICHERMOT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HEROMOTOCO','Hero MotoCorp','NSE','EQUITY','EQ','HEROMOTOCO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BAJAJ-AUTO','Bajaj Auto','NSE','EQUITY','EQ','BAJAJ-AUTO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TVSMOTOR','TVS Motor','NSE','EQUITY','EQ','TVSMOTOR.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('INDIGO','InterGlobe Aviation','NSE','EQUITY','EQ','INDIGO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IRCTC','IRCTC','NSE','EQUITY','EQ','IRCTC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PERSISTENT','Persistent Systems','NSE','EQUITY','EQ','PERSISTENT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('COFORGE','Coforge','NSE','EQUITY','EQ','COFORGE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MPHASIS','Mphasis','NSE','EQUITY','EQ','MPHASIS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TECHM','Tech Mahindra','NSE','EQUITY','EQ','TECHM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DRREDDY','Dr Reddys Labs','NSE','EQUITY','EQ','DRREDDY.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CIPLA','Cipla','NSE','EQUITY','EQ','CIPLA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DIVISLAB','Divis Laboratories','NSE','EQUITY','EQ','DIVISLAB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('APOLLOHOSP','Apollo Hospitals','NSE','EQUITY','EQ','APOLLOHOSP.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('AUROPHARMA','Aurobindo Pharma','NSE','EQUITY','EQ','AUROPHARMA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BIOCON','Biocon','NSE','EQUITY','EQ','BIOCON.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BRITANNIA','Britannia','NSE','EQUITY','EQ','BRITANNIA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NESTLEIND','Nestle India','NSE','EQUITY','EQ','NESTLEIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DABUR','Dabur','NSE','EQUITY','EQ','DABUR.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('GODREJCP','Godrej Consumer','NSE','EQUITY','EQ','GODREJCP.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('INDUSINDBK','IndusInd Bank','NSE','EQUITY','EQ','INDUSINDBK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('FEDERALBNK','Federal Bank','NSE','EQUITY','EQ','FEDERALBNK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BANKBARODA','Bank of Baroda','NSE','EQUITY','EQ','BANKBARODA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CANBK','Canara Bank','NSE','EQUITY','EQ','CANBK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PNB','Punjab National Bank','NSE','EQUITY','EQ','PNB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IDFCFIRSTB','IDFC First Bank','NSE','EQUITY','EQ','IDFCFIRSTB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BANDHANBNK','Bandhan Bank','NSE','EQUITY','EQ','BANDHANBNK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('AUBANK','AU Small Finance Bank','NSE','EQUITY','EQ','AUBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BSE','BSE Ltd','NSE','EQUITY','EQ','BSE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CDSL','CDSL','NSE','EQUITY','EQ','CDSL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ANGELONE','Angel One','NSE','EQUITY','EQ','ANGELONE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CHOLAFIN','Cholamandalam Finance','NSE','EQUITY','EQ','CHOLAFIN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SHRIRAMFIN','Shriram Finance','NSE','EQUITY','EQ','SHRIRAMFIN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MUTHOOTFIN','Muthoot Finance','NSE','EQUITY','EQ','MUTHOOTFIN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PFC','Power Finance Corp','NSE','EQUITY','EQ','PFC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('RECLTD','REC Ltd','NSE','EQUITY','EQ','RECLTD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('LICI','LIC','NSE','EQUITY','EQ','LICI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HDFCLIFE','HDFC Life','NSE','EQUITY','EQ','HDFCLIFE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SBILIFE','SBI Life','NSE','EQUITY','EQ','SBILIFE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ICICIGI','ICICI Lombard','NSE','EQUITY','EQ','ICICIGI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ICICIPRULI','ICICI Prudential Life','NSE','EQUITY','EQ','ICICIPRULI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('GAIL','GAIL','NSE','EQUITY','EQ','GAIL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IOC','Indian Oil','NSE','EQUITY','EQ','IOC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BPCL','BPCL','NSE','EQUITY','EQ','BPCL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PETRONET','Petronet LNG','NSE','EQUITY','EQ','PETRONET.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('JINDALSTEL','Jindal Steel','NSE','EQUITY','EQ','JINDALSTEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NMDC','NMDC','NSE','EQUITY','EQ','NMDC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SAIL','SAIL','NSE','EQUITY','EQ','SAIL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HINDZINC','Hindustan Zinc','NSE','EQUITY','EQ','HINDZINC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('AMBUJACEM','Ambuja Cements','NSE','EQUITY','EQ','AMBUJACEM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ACC','ACC','NSE','EQUITY','EQ','ACC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('GRASIM','Grasim','NSE','EQUITY','EQ','GRASIM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SHREECEM','Shree Cement','NSE','EQUITY','EQ','SHREECEM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CONCOR','Container Corporation','NSE','EQUITY','EQ','CONCOR.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ASHOKLEY','Ashok Leyland','NSE','EQUITY','EQ','ASHOKLEY.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BHEL','BHEL','NSE','EQUITY','EQ','BHEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CGPOWER','CG Power','NSE','EQUITY','EQ','CGPOWER.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CUMMINSIND','Cummins India','NSE','EQUITY','EQ','CUMMINSIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('POLYCAB','Polycab','NSE','EQUITY','EQ','POLYCAB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('VOLTAS','Voltas','NSE','EQUITY','EQ','VOLTAS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('INDHOTEL','Indian Hotels','NSE','EQUITY','EQ','INDHOTEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('LODHA','Macrotech Developers','NSE','EQUITY','EQ','LODHA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('GODREJPROP','Godrej Properties','NSE','EQUITY','EQ','GODREJPROP.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MOTHERSON','Samvardhana Motherson','NSE','EQUITY','EQ','MOTHERSON.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('APARINDS','Apar Industries','NSE','EQUITY','EQ','APARINDS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ABCAPITAL','Aditya Birla Capital','NSE','EQUITY','EQ','ABCAPITAL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('360ONE','360 One WAM','NSE','EQUITY','EQ','360ONE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ACUTAAS','Acutaas Chemicals','NSE','EQUITY','EQ','ACUTAAS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ADANIENSOL','Adani Energy Solutions','NSE','EQUITY','EQ','ADANIENSOL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ALKEM','Alkem Laboratories','NSE','EQUITY','EQ','ALKEM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('AMBER','Amber Enterprises','NSE','EQUITY','EQ','AMBER.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ANANDRATHI','Anand Rathi Wealth','NSE','EQUITY','EQ','ANANDRATHI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('APOLLOTYRE','Apollo Tyres','NSE','EQUITY','EQ','APOLLOTYRE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('APLAPOLLO','APL Apollo Tubes','NSE','EQUITY','EQ','APLAPOLLO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ASTRAL','Astral','NSE','EQUITY','EQ','ASTRAL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ATHERENERG','Ather Energy','NSE','EQUITY','EQ','ATHERENERG.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BAJAJHLDNG','Bajaj Holdings','NSE','EQUITY','EQ','BAJAJHLDNG.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BANKINDIA','Bank of India','NSE','EQUITY','EQ','BANKINDIA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BDL','Bharat Dynamics','NSE','EQUITY','EQ','BDL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BHARATFORG','Bharat Forge','NSE','EQUITY','EQ','BHARATFORG.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BLUESTARCO','Blue Star','NSE','EQUITY','EQ','BLUESTARCO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BOSCHLTD','Bosch','NSE','EQUITY','EQ','BOSCHLTD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CANFINHOME','Can Fin Homes','NSE','EQUITY','EQ','CANFINHOME.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CAMS','CAMS','NSE','EQUITY','EQ','CAMS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CROMPTON','Crompton','NSE','EQUITY','EQ','CROMPTON.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('CUB','City Union Bank','NSE','EQUITY','EQ','CUB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DIXON','Dixon Technologies','NSE','EQUITY','EQ','DIXON.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('GLENMARK','Glenmark','NSE','EQUITY','EQ','GLENMARK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('GMRAIRPORT','GMR Airports','NSE','EQUITY','EQ','GMRAIRPORT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('INDIANB','Indian Bank','NSE','EQUITY','EQ','INDIANB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('INDUSTOWER','Indus Towers','NSE','EQUITY','EQ','INDUSTOWER.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IRFC','IRFC','NSE','EQUITY','EQ','IRFC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('JUBLFOOD','Jubilant FoodWorks','NSE','EQUITY','EQ','JUBLFOOD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KAYNES','Kaynes Technology','NSE','EQUITY','EQ','KAYNES.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KEI','KEI Industries','NSE','EQUITY','EQ','KEI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KPITTECH','KPIT Technologies','NSE','EQUITY','EQ','KPITTECH.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('LUPIN','Lupin','NSE','EQUITY','EQ','LUPIN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MANAPPURAM','Manappuram Finance','NSE','EQUITY','EQ','MANAPPURAM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MARICO','Marico','NSE','EQUITY','EQ','MARICO.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MAZDOCK','Mazagon Dock','NSE','EQUITY','EQ','MAZDOCK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MANKIND','Mankind Pharma','NSE','EQUITY','EQ','MANKIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MAXHEALTH','Max Healthcare','NSE','EQUITY','EQ','MAXHEALTH.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MFSL','Max Financial','NSE','EQUITY','EQ','MFSL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NATIONALUM','National Aluminium','NSE','EQUITY','EQ','NATIONALUM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NAUKRI','Info Edge','NSE','EQUITY','EQ','NAUKRI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NBCC','NBCC','NSE','EQUITY','EQ','NBCC.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('OBEROIRLTY','Oberoi Realty','NSE','EQUITY','EQ','OBEROIRLTY.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('OFSS','Oracle Financial Services','NSE','EQUITY','EQ','OFSS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('OIL','Oil India','NSE','EQUITY','EQ','OIL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PAGEIND','Page Industries','NSE','EQUITY','EQ','PAGEIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PATANJALI','Patanjali Foods','NSE','EQUITY','EQ','PATANJALI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PAYTM','One 97 Communications','NSE','EQUITY','EQ','PAYTM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PIIND','PI Industries','NSE','EQUITY','EQ','PIIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PNBHOUSING','PNB Housing Finance','NSE','EQUITY','EQ','PNBHOUSING.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('POONAWALLA','Poonawalla Fincorp','NSE','EQUITY','EQ','POONAWALLA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PRESTIGE','Prestige Estates','NSE','EQUITY','EQ','PRESTIGE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('RAMCOCEM','Ramco Cements','NSE','EQUITY','EQ','RAMCOCEM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('RBLBANK','RBL Bank','NSE','EQUITY','EQ','RBLBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SONACOMS','Sona BLW','NSE','EQUITY','EQ','SONACOMS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SRF','SRF','NSE','EQUITY','EQ','SRF.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SUPREMEIND','Supreme Industries','NSE','EQUITY','EQ','SUPREMEIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SUZLON','Suzlon Energy','NSE','EQUITY','EQ','SUZLON.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SYNGENE','Syngene','NSE','EQUITY','EQ','SYNGENE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TATACOMM','Tata Communications','NSE','EQUITY','EQ','TATACOMM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TATAELXSI','Tata Elxsi','NSE','EQUITY','EQ','TATAELXSI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TORNTPHARM','Torrent Pharma','NSE','EQUITY','EQ','TORNTPHARM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TORNTPOWER','Torrent Power','NSE','EQUITY','EQ','TORNTPOWER.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('UNOMINDA','UNO Minda','NSE','EQUITY','EQ','UNOMINDA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('VBL','Varun Beverages','NSE','EQUITY','EQ','VBL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ZEEL','Zee Entertainment','NSE','EQUITY','EQ','ZEEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ZYDUSLIFE','Zydus Lifesciences','NSE','EQUITY','EQ','ZYDUSLIFE.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('HYUNDAI','Hyundai Motor India','NSE','EQUITY','EQ','HYUNDAI.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MOTILALOFS','Motilal Oswal','NSE','EQUITY','EQ','MOTILALOFS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NAM-INDIA','Nippon Life India AMC','NSE','EQUITY','EQ','NAM-INDIA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('VMM','Vishal Mega Mart','NSE','EQUITY','EQ','VMM.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SYRMA','Syrma SGS','NSE','EQUITY','EQ','SYRMA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NAVINFLUOR','Navin Fluorine','NSE','EQUITY','EQ','NAVINFLUOR.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KARURVYSYA','Karur Vysya Bank','NSE','EQUITY','EQ','KARURVYSYA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DATAPATTNS','Data Patterns','NSE','EQUITY','EQ','DATAPATTNS.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('COROMANDEL','Coromandel International','NSE','EQUITY','EQ','COROMANDEL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('UJJIVANSFB','Ujjivan Small Finance','NSE','EQUITY','EQ','UJJIVANSFB.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ENRIN','Siemens Energy India','NSE','EQUITY','EQ','ENRIN.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SAGILITY','Sagility','NSE','EQUITY','EQ','SAGILITY.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('MAHABANK','Bank of Maharashtra','NSE','EQUITY','EQ','MAHABANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KFINTECH','KFin Technologies','NSE','EQUITY','EQ','KFINTECH.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('PHOENIXLTD','Phoenix Mills','NSE','EQUITY','EQ','PHOENIXLTD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('KALYANKJIL','Kalyan Jewellers','NSE','EQUITY','EQ','KALYANKJIL.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SWIGGY','Swiggy','NSE','EQUITY','EQ','SWIGGY.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('TMPV','Tata Motors PV','NSE','EQUITY','EQ','TMPV.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IDEA','Vodafone Idea','NSE','EQUITY','EQ','IDEA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('YESBANK','Yes Bank','NSE','EQUITY','EQ','YESBANK.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IREDA','IREDA','NSE','EQUITY','EQ','IREDA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('IEX','Indian Energy Exchange','NSE','EQUITY','EQ','IEX.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('EXIDEIND','Exide Industries','NSE','EQUITY','EQ','EXIDEIND.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DALBHARAT','Dalmia Bharat','NSE','EQUITY','EQ','DALBHARAT.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('NUVAMA','Nuvama Wealth','NSE','EQUITY','EQ','NUVAMA.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SAMMAANCAP','Sammaan Capital','NSE','EQUITY','EQ','SAMMAANCAP.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BTCUSD','Bitcoin','NSE','EQUITY','EQ','BTCUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ETHUSD','Ethereum','NSE','EQUITY','EQ','ETHUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('BNBUSD','BNB','NSE','EQUITY','EQ','BNBUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('SOLUSD','Solana','NSE','EQUITY','EQ','SOLUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('XRPUSD','XRP','NSE','EQUITY','EQ','XRPUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('ADAUSD','Cardano','NSE','EQUITY','EQ','ADAUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('DOGEUSD','Dogecoin','NSE','EQUITY','EQ','DOGEUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true),
('LINKUSD','Chainlink','NSE','EQUITY','EQ','LINKUSD.NS','INR','chromechart_initial_watchlist','2026-12-07',true)
on conflict(exchange,symbol,series) do update set display_name=excluded.display_name,chart_symbol=excluded.chart_symbol,source=excluded.source,source_as_of=excluded.source_as_of,active=excluded.active,updated_at=now();
