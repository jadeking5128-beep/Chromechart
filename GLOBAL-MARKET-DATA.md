# ChromeChart global market data contract

## Product scope

ChromeChart is a global market research terminal. The first catalogue foundation includes exchange metadata for North America, Europe, Asia-Pacific, South America and Africa. A seeded exchange row means the exchange is supported by the data model; it does **not** mean instrument coverage or a market-data feed is active.

## Exchange identity

Use ISO 10383 Market Identifier Codes (MICs) as canonical exchange identifiers. Never use a ticker alone as a global primary key. The canonical instrument identity is the internal UUID plus exchange MIC and symbol. Currency and exchange timezone come from the exchange/instrument reference data.

## Database

Migration `202612070002_global_market_foundation.sql` adds:

- `market_exchanges`: exchange MIC, country, region, timezone, currency and intended delay.
- `global_market_instruments`: equities, ETFs, ADRs, REITs and other instruments.
- `global_market_indices`: index reference metadata.
- `global_instrument_identifiers`: ISIN, CUSIP, SEDOL, FIGI and vendor identifiers.
- `global_catalog_sync_runs`: auditable import history.

The earlier NSE/BSE tables remain intact for rollback and historical reference. The global schema is separate and does not silently migrate or reinterpret legacy records.

## Data policy

The application must not describe a source as exchange-certified, real-time, delayed by a specific number of minutes, or licensed for redistribution unless the provider agreement and exchange permissions establish that fact. Delayed-data access does not automatically grant public display, caching or redistribution rights.

Every quote and candle should include: provider, provider instrument ID, exchange MIC, currency, source timestamp, received timestamp, delay classification, adjustment status and quality status. Missing or stale data must be shown as unavailable rather than interpolated or fabricated.

## Public chart display

The frontend embeds TradingView's Advanced Chart widget for global equity chart display. The widget supplies its own hosted market data and symbol search for markets available to TradingView. It is not a programmatic data feed: ChromeChart does not extract widget data, use it for scanner calculations, or represent it as exchange-certified data. Market availability and real-time/delayed status vary by exchange entitlement. Global equity quote and candle API routes remain gated until a separately licensed programmatic provider is configured and validated.

## Provider adapter contract

The backend adapter must expose normalized methods:

- `searchInstruments(query, filters)`
- `getInstrument(instrumentId)`
- `getQuote(instrumentId)`
- `getCandles(instrumentId, interval, from, to)`
- `getIndices(exchangeMic)`
- `getMarketStatus(exchangeMic, at)`

Adapters must implement bounded timeouts, retry only transient errors, respect provider rate limits, and preserve upstream source timestamps. Cache keys must include provider, instrument identity, interval and adjustment mode. Do not fall back between providers within a single time series unless the source transition is explicit in the response.

## Release gates

A provider is not production-enabled until commercial display and redistribution permissions are documented, the exchange coverage list is verified, timestamps and delays are measured, historical continuity is tested, and outage/rate-limit behavior is covered by automated tests. Do not use unofficial scraping endpoints as the production feed.

## Provider evaluation: QUODD / Xignite

QUODD (which operates the Xignite market-data product catalogue) is a candidate for the first licensed delayed-data integration. Its published Global Delayed Stock Quotes product describes more than 50 international exchanges and more than 150,000 global equities, depositary receipts and ETFs, with quote timestamps and chart-bar capabilities. Its historical product describes end-of-day and historical data across more than 80 exchanges. Actual entitlements, exchange list, chart-bar access, delay, public display, caching and redistribution must be confirmed in a written quote and agreement before integration.

Useful vendor references:
- Global delayed equities: https://www.xignite.com/Product/global-stock-quote-data
- Global historical equities: https://www.xignite.com/product/historical-stock-prices
- Developer portal: https://developer.quodd.com/

This is a vendor candidate, not an active subscription or an implemented adapter. Do not set production readiness flags merely because an API token exists.

## Index data scope

The first Xignite adapter implements global delayed equity quotes and chart bars. Index reference records can be imported into `global_market_indices`, but index pricing/charting is not enabled by the equity adapter. Index prices require a separate index-data entitlement and a separately validated provider adapter. The UI therefore keeps index chart actions disabled until that adapter is implemented and tested; it must not route an index symbol through the equity endpoint.
