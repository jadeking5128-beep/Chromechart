# ChromeChart API service

The production frontend uses this Node.js API service hosted on Render:

- Production API: https://chromechart-api.onrender.com
- Health: GET /api/health
- Search: GET /api/search?q=...
- Quote: GET /api/quote?symbol=RELIANCE.NS&market=india
- Batch quotes: GET /api/quotes?symbols=RELIANCE.NS,TCS.NS&market=india (1–10 symbols)
- OHLCV: GET /api/series?symbol=RELIANCE.NS&market=india&interval=1d&outputsize=300

## Data providers

- Indian equities: Yahoo Finance's public chart endpoint. This is unofficial, may be delayed, throttled, incomplete, or unavailable, and is not a licensed NSE/BSE real-time feed.
- Digital assets: Kraken public spot market-data REST endpoints, quoted in USD for configured pairs. Public endpoints do not require an API key; provider availability and reuse terms still apply.

No API key is required by the current implementation. Do not add secrets to browser code or commit credentials to this repository. Kraken's public API access does not itself establish commercial display or redistribution permission; obtain written confirmation before a public commercial launch.

## Operations and limits

The service is a Node.js HTTP API. Render configuration:

- Build: `npm --prefix api-server install --omit=dev`
- Start: `npm --prefix api-server start`
- Node.js: 20 or later
- Port: Render's `PORT` environment variable
- CORS: `ALLOWED_ORIGINS` is an optional comma-separated allowlist. The default includes the ChromeChart production origin.
- Cache: short-lived in-memory response caching
- Throttle: basic per-client request limiting
- Timeouts: upstream data requests are bounded

The free Render service may spin down while idle; the first request after inactivity can take longer.

## Important limitations

This is an educational market-structure research interface, not a brokerage or execution system. It does not place orders, connect to broker accounts, or guarantee data completeness, accuracy, latency, or availability. Public endpoints are not a substitute for exchange-licensed data. Confirm the provider's terms and applicable exchange display/redistribution permissions before using data in a public commercial product.
