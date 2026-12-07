-- Harden the global catalogue Data API privileges.
-- RLS controls rows; these grants separately restrict which roles can write.
revoke all on table
  public.market_exchanges,
  public.global_market_instruments,
  public.global_market_indices,
  public.global_instrument_identifiers,
  public.global_catalog_sync_runs
from public, anon, authenticated, service_role;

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
