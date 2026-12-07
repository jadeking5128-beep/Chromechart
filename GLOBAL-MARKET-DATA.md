# ChromeChart global market data contract

## Product scope

ChromeChart is a global market research terminal. The catalogue foundation spans exchange metadata across North America, Europe, Asia-Pacific, South America and Africa. A seeded exchange row describes the data model only; it does not imply complete listings or an active price feed.

## Exchange identity

Use ISO 10383 Market Identifier Codes (MICs) as canonical exchange identifiers. Never use a ticker alone as a global primary key. The canonical instrument identity is the internal UUID plus exchange MIC and symbol. Currency and exchange timezone come from verified exchange/instrument reference data.

## Database

Migration `202612070002_global_market_foundation.sql` adds:

- `market_exchanges`: exchange MIC, country, region, timezone, currency and intended delay.
- `global_market_instruments`: equities, ETFs, ADRs, REITs and other instruments.
- `global_market_indices`: index reference metadata.
- `global_instrument_identifiers`: ISIN, CUSIP, SEDOL, FIGI and vendor identifiers.
- `global_catalog_sync_runs`: auditable import history.

The earlier NSE/BSE tables remain intact for rollback and historical reference. The global schema is separate and does not silently reinterpret legacy records.

## Data policy and quality contract

The application must not describe a source as exchange-certified, real-time, delayed by a specific number of minutes, or licensed for redistribution unless the provider agreement and exchange permissions establish that fact. Delayed-data access does not automatically grant public display, caching or redistribution rights.

Every quote and candle should preserve provider, provider instrument ID, exchange MIC, currency, source timestamp, received timestamp, delay classification, adjustment status and quality status. Missing, malformed or stale data must be shown as unavailable rather than interpolated or fabricated.

The Xignite adapter normalizes candles, sorts them by source timestamp, removes duplicate timestamps and rejects invalid OHLC/volume records before the frontend or scanner sees them. This is basic structural validation, not proof that upstream prices are correct or current.

## Chart rendering and data routing

ChromeChart uses TradingView's hosted Advanced Chart widget only as a display-only fallback when the authorized programmatic feed is not ready. The widget supplies its own hosted data and symbol search. ChromeChart does not extract widget data, use it for scanner calculations, or represent it as exchange-certified data.

When `GET /api/market/status` reports `priceFeedReady=true`, the frontend requests normalized candles from the backend and renders them with TradingView Lightweight Charts. In this mode, the same authorized provider data path can power the chart and the scanner. A failed or unavailable programmatic request never silently substitutes scraped widget data into calculations.

Market availability and real-time/delayed status vary by provider and exchange entitlement. Index pricing is not enabled by the equity adapter.

## Provider adapter contract

The backend adapter should expose normalized methods:

- `searchInstruments(query, filters)`
- `getInstrument(instrumentId)`
- `getQuote(instrumentId)`
- `getCandles(instrumentId, interval, from, to)`
- `getIndices(exchangeMic)`
- `getMarketStatus(exchangeMic, at)`

Adapters must implement bounded timeouts, retry only transient errors, respect provider rate limits, preserve upstream timestamps, and return explicit source/delay metadata. Cache keys must include provider, instrument identity, interval and adjustment mode. Do not fall back between providers within a single time series unless the source transition is explicit in the response.

## Release gates

A provider is not production-enabled until commercial display and redistribution permissions are documented, the exchange coverage list is verified, timestamps and delays are measured, historical continuity is tested, and outage/rate-limit behavior is covered by automated tests. Do not use unofficial scraping endpoints as the production feed.

## Provider evaluation: QUODD / Xignite

QUODD (which operates the Xignite market-data product catalogue) is a candidate for the first licensed delayed-data integration. Its published Global Delayed Stock Quotes product describes international exchange coverage and chart-bar capabilities. Actual entitlements, exchange list, delay, public display, caching and redistribution must be confirmed in a written quote and agreement before integration.

Useful vendor references:
- Global delayed equities: https://www.xignite.com/Product/global-stock-quote-data
- Global historical equities: https://www.xignite.com/product/historical-stock-prices
- Developer portal: https://developer.quodd.com/

This is a provider candidate, not an active subscription. Do not set production readiness flags merely because an API token exists.

## Index data scope

The Xignite adapter currently implements global delayed equity quotes and chart bars. Index reference records can be imported into `global_market_indices`, but index pricing/charting is not enabled by the equity adapter. Index prices require a separate index-data entitlement and a separately validated provider adapter. Never route an index symbol through the equity endpoint.
