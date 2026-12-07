# ChromeChart API service

This directory contains the Node.js API proxy deployed as the separate Render web service `chromechart-api`.

## Required environment variable

Set this on the **chromechart-api web service** in Render:

- `TWELVE_DATA_API_KEY`: your private Twelve Data API key.
- `ALLOWED_ORIGINS` (optional): comma-separated browser origins. Defaults include the production Vercel domain, the static Render domain, and localhost development origins.

Do not put the API key in `terminal.html`, any browser-side JavaScript, GitHub, or a public issue.

## Commands

- Build: `npm --prefix api-server install --omit=dev`
- Start: `npm --prefix api-server start`

## Routes

- `GET /api/health` — service status and whether a key is configured (never returns the key).
- `GET /api/search?q=...` — provider symbol search.
- `GET /api/catalog?type=stocks|etfs&symbol=...` — bounded catalog lookup; a symbol, country, or exchange filter is required.
- `GET /api/quote?symbol=...` — single quote.
- `GET /api/quotes?symbols=AAPL,MSFT` — quote batch, limited to ten symbols.
- `GET /api/series?symbol=AAPL&interval=1day&outputsize=300` — validated OHLCV time series.
- `GET /api/usage` — provider API usage summary.

The API applies short-lived in-memory caching, basic per-IP throttling, input validation, timeout handling, and CORS origin checks. Render's free web service can spin down while idle, so the first request may be slower.

## Current scope and limitations

This is a market-data proxy and educational research terminal, not an execution system. The Twelve Data plan controls which instruments, exchanges, intraday intervals, real-time feeds, and display/redistribution rights are available. The Basic individual plan is for internal/non-display use and must not be used to publish market data to external users. Confirm the correct commercial/display licence before making the data publicly available.

The current screener scans up to ten symbols in the user's local watchlist. Watchlists and chart settings are stored in browser local storage, not a shared database.
