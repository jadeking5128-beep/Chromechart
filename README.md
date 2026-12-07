# ChromeChart

ChromeChart is a browser-based market-structure research terminal with a monochrome ChromeDisk identity.

**Production:** https://chromechart.vercel.app  
**Market-data API:** https://chromechart-api.onrender.com  
**Repository:** https://github.com/jadeking5128-beep/Chromechart

## Product scope

ChromeChart is a global market research and charting terminal. The interface is being migrated from the earlier India-first prototype to an exchange-neutral model.

- Global exchange directory built around ISO 10383 MIC identifiers.
- Initial exchange metadata spans North America, Europe, Asia-Pacific, South America and Africa.
- Global equities, ETFs, ADRs, REITs and indices are supported by the catalogue model.
- Delayed data is the planned production data model.
- Global equity charts use the embedded TradingView public widget only when the licensed programmatic feed is unavailable. When the configured Xignite feed passes the backend readiness checks, ChromeChart renders normalized provider candles directly with Lightweight Charts. The widget remains display-only and is never scraped or used for scanner calculations.
- The widget has its own symbol search for markets it supports. The app's dropdown remains a curated starter list until an authorized global reference catalogue is provisioned.
- Global equity quotes, candles and scanner calculations remain gated until a separately licensed programmatic data feed, exchange entitlements and permitted use are verified. When ready, the same normalized feed powers charts and the scanner.
- Crypto charts and the configured crypto scanner use Kraken's public OHLC endpoints. This is a separate data path from global equities.
- The curated symbol list in the interface is navigation scaffolding, not a complete or authoritative exchange listing.

## Architecture

- `index.html`: single-page frontend and chart interface.
- `api-server/server.js`: Node.js API proxy hosted on Render.
- `api-server/package.json`: API service scripts.
- `SIGNAL-METHODOLOGY.md`: exact scanner and indicator methodology.

Render service commands:

```sh
npm --prefix api-server install --omit=dev
npm --prefix api-server start
```

The service uses Render's `PORT` variable. `ALLOWED_ORIGINS` can override the default CORS allowlist.

## Local development

1. Serve the repository root with any static HTTP server.
2. Start the API service with `npm --prefix api-server start`.
3. For local browser access, add the local frontend origin to the API service's `ALLOWED_ORIGINS` setting.
4. Open the frontend through the local static server.

The API service may sleep on Render's free plan; the first request after inactivity can take longer.

## Research disclaimer

ChromeChart is an educational market-data visualization and research interface. Its classifications are simple descriptive heuristics, not predictions, probabilities, or recommendations. It does not connect to brokerage accounts or execute transactions. No accuracy, completeness, latency, or availability is guaranteed.

See [SIGNAL-METHODOLOGY.md](SIGNAL-METHODOLOGY.md) for the implemented calculations and validation limitations.


## Exchange catalogue and Supabase

The market directory supports NSE/BSE equity, ETF and index records. The Supabase schema is in `supabase/migrations/202612070001_market_catalogue.sql`.

Set these secrets on Render (never in browser code):
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MARKET_CATALOG_IMPORT_TOKEN` (long random secret used only for authorized catalogue imports)

The API exposes:
- `GET /api/catalog/status`
- `GET /api/indices?exchange=NSE|BSE`
- `GET /api/instruments?exchange=NSE|BSE&type=EQUITY|ETF&q=...`
- `POST /api/admin/instruments/import` (Bearer token; normalized JSON payload; max 5,000 records per request)

The initial SQL migration seeds a starter watchlist and index reference list. It is **not** the complete exchange security master. To achieve full NSE/BSE coverage, import current exchange/vendor master files under the relevant data-display and redistribution terms. BSE scrip masters include exchange-specific scrip codes and ISINs; these must not be guessed from NSE tickers. Instruments without a verified chart mapping remain searchable but do not show an Open Chart action.

Market-data permissions are separate from public accessibility. NSE describes licensed real-time, snapshot, delayed and historical products, while BSE offers exchange-verified market/reference products. Obtain written permission for the intended display, caching and redistribution model before presenting exchange data as official or real-time.

## Global catalogue and Supabase

The global schema is defined in `supabase/migrations/202612070002_global_market_foundation.sql`. It adds MIC-based exchange metadata, global instruments, indices, provider identifiers and catalogue import audit records. The previous NSE/BSE schema remains intact as legacy data and is not automatically reinterpreted.

Render environment variables for the global catalogue:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `MARKET_CATALOG_IMPORT_TOKEN` (long random secret for controlled imports)

Global API routes:
- `GET /api/market/status`
- `GET /api/exchanges`
- `GET /api/catalog/status`
- `GET /api/indices?exchange=XNAS`
- `GET /api/instruments?exchange=XNAS&type=EQUITY&q=Apple`
- `POST /api/admin/global-instruments/import` (Bearer token; normalized JSON; maximum 5,000 instruments per request)

The seeded exchange list describes the data model's supported exchange universe. It does not imply a live feed, complete security master or current listing coverage. Only import authorized exchange/vendor reference data and verified provider-symbol mappings.

See [GLOBAL-MARKET-DATA.md](GLOBAL-MARKET-DATA.md) for the provider contract and production release gates.

## Licensed delayed-data provider configuration

The first provider adapter targets the Xignite Global Delayed Quotes API. The vendor describes delayed equity quotes across more than 50 exchanges, and a chart-bars operation. Actual exchange entitlements and display/redistribution permissions are contract-specific.

Set these Render secrets only after the vendor account and permitted display terms are in place:
- `MARKET_DATA_PROVIDER=xignite`
- `XIGNITE_API_TOKEN`
- `MARKET_DATA_LICENSE_CONFIRMED=true` (only after written permission for the intended public display, caching and redistribution)

The backend verifies provider authentication through its exchange-list operation, requires the global catalogue and at least one verified provider mapping, and still validates each requested instrument. API tokens remain server-side. The former unofficial Yahoo Finance fallback has been removed. TradingView widget data is not used as an API feed or as input to scanner calculations. The frontend automatically selects the authorized Lightweight Charts data path only when `/api/market/status` reports `priceFeedReady=true`; otherwise it uses the hosted display-only widget. Global scanner requests also remain locked unless that readiness check passes.

Provider references: [Global delayed stock quotes](https://www.xignite.com/Product/global-stock-quote-data) · [Global historical prices](https://www.xignite.com/product/historical-stock-prices) · [Developer portal](https://developer.quodd.com/).
