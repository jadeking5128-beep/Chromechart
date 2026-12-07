# ChromeChart

ChromeChart is a browser-based market-charting and technical-research interface with a monochrome ChromeDisk visual identity.

**Production:** https://chromechart.vercel.app  
**Public-data API:** https://chromechart-api.onrender.com  
**Repository:** https://github.com/jadeking5128-beep/Chromechart

## Strict no-key operating policy

ChromeChart is maintained with a hard constraint: **no market-data API keys, no paid data subscriptions, and no trial accounts**. The application must not request or depend on them.

The product therefore separates two different capabilities:

- **Equities and indices:** hosted TradingView chart widget for visual charting only. ChromeChart does not extract its data, feed it into indicators, or use it for scanner results. Symbol search inside the hosted widget is provided by the widget itself.
- **Crypto:** Kraken's public Spot REST endpoints for USD-quoted pairs, OHLC candles and ticker snapshots. These public market-data endpoints do not require an account or API key. The available pair catalogue is discovered from Kraken's public AssetPairs endpoint.

The no-key policy imposes real limits. There is no complete, licensed, programmatic global stock feed available under this constraint. Global equities are not scanned, and their chart widget is not a programmatic data source. Crypto coverage is limited to pairs listed by Kraken; Kraken OHLC returns at most 720 recent candles per request. Data availability, history and rate limits are controlled by the source.

## Features

- ChromeDisk-inspired dark charting interface.
- Hosted global equity/index charts for display only.
- Dynamic Kraken USD spot-pair discovery and search.
- Candlestick and volume charts using Lightweight Charts.
- EMA, RSI, MACD, relative-volume and swing-reference calculations on returned crypto candles.
- Five-condition descriptive scanner for a small configured crypto watchlist.
- Explicit source labels and a visible no-key operating mode.
- No brokerage connection, order execution, API-key fields, or subscription dependency.

## Architecture

- `index.html`: single-page frontend and chart interface.
- `api-server/server.js`: Node.js public-data proxy hosted on Render.
- `api-server/providers/kraken.js`: keyless Kraken public Spot adapter.
- `api-server/tests/`: unit tests for pair normalization, candle quality and the no-key boundary.
- `SIGNAL-METHODOLOGY.md`: exact scanner calculations and limitations.

Render start command:

```sh
npm --prefix api-server start
```

Only the standard `PORT` and optional `ALLOWED_ORIGINS` runtime settings are used. No API keys, database credentials or provider secrets are required.

## Local development

1. Serve the repository root with a static HTTP server.
2. Start the API with `npm --prefix api-server start`.
3. If using a different frontend origin, add it to `ALLOWED_ORIGINS`.
4. Open the frontend through the static server.

## Research limitations

Scanner labels are descriptive technical classifications of historical candles. They are not forecasts, probabilities, recommendations or guarantees of performance. The scanner's small watchlist is not the entire Kraken market. Historical candles can be incomplete or revised by the upstream provider. Do not treat the interface as an execution or portfolio-management system.

See [SIGNAL-METHODOLOGY.md](SIGNAL-METHODOLOGY.md) and [GLOBAL-MARKET-DATA.md](GLOBAL-MARKET-DATA.md) for the data boundaries.
