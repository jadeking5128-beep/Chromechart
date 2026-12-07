# ChromeChart API service

The production frontend uses this Node.js API service hosted on Render:

- Production API: https://chromechart-api.onrender.com
- Health: `GET /api/health`
- Market-data readiness: `GET /api/market/status`
- Search: `GET /api/search?q=...`
- Quote: `GET /api/quote?symbol=BTCUSD&market=crypto`
- Batch quotes: `GET /api/quotes?symbols=BTCUSD,ETHUSD&market=crypto`
- OHLCV: `GET /api/series?symbol=BTCUSD&market=crypto&interval=1d&outputsize=300`
- Global equity OHLCV: `GET /api/series?symbol=AAPL&exchange=XNAS&market=global&interval=1d` (licensed provider and verified mapping required)

## Data providers

- Digital assets: Kraken public spot OHLC and ticker REST endpoints, quoted in USD for configured pairs. Public endpoints do not require an API key. Data availability, rate limits and reuse rights still apply.
- Global equities: Xignite/QUODD adapter for provider-authorized delayed quotes and chart bars. The adapter is disabled unless `MARKET_DATA_PROVIDER=xignite`, `XIGNITE_API_TOKEN` is present, and `MARKET_DATA_LICENSE_CONFIRMED=true`. A valid token alone does not establish exchange coverage or public display rights.
- TradingView Advanced Chart is used only by the frontend as a hosted display widget when the licensed programmatic path is not ready. It is not a backend feed and must not be scraped or used for scanner calculations.
- Yahoo Finance fallback and TradingView scraping are not part of the production data path.

## Configuration

Set server-side Render environment variables only after the corresponding provider agreement is in place:

- `MARKET_DATA_PROVIDER=xignite`
- `XIGNITE_API_TOKEN`
- `MARKET_DATA_LICENSE_CONFIRMED=true` only after written permission for the intended public display, caching and redistribution.
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` for read-only catalogue queries (public anon key; RLS limits reads to active catalogue rows).
- `SUPABASE_SERVICE_ROLE_KEY` only for server-side catalogue imports; never place it in browser code.
- `MARKET_CATALOG_IMPORT_TOKEN` for the protected import endpoints.

Never expose service-role keys, provider tokens or import tokens in browser code or commit them to Git.

## Operations and limits

- Build: `npm --prefix api-server install --omit=dev`
- Start: `npm --prefix api-server start`
- Node.js: 20 or later
- Port: Render's `PORT` environment variable
- CORS: `ALLOWED_ORIGINS` is an optional comma-separated allowlist.
- Cache: short-lived in-memory response caching.
- Throttle: basic per-client request limiting.
- Upstream requests use bounded timeouts.

The free Render service may spin down while idle; the first request after inactivity can take longer.

## Important limitations

This is an educational market-structure research interface, not a brokerage or execution system. It does not place orders, connect to broker accounts, or guarantee data completeness, accuracy, latency, or availability. Public endpoints are not a substitute for exchange-licensed data. Confirm the provider's terms and applicable exchange display/redistribution permissions before using data in a public commercial product.
