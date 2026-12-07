# ChromeChart market-data contract

## Non-negotiable operating constraint

ChromeChart runs without market-data API keys, paid subscriptions or trial accounts. The codebase must not introduce a credentialed data provider or a hidden fallback that violates this constraint.

## Available data paths

### Equities and indices

Equity and index charts are rendered through the hosted TradingView Advanced Chart widget in the browser. This is a display-only integration. ChromeChart does not scrape its network requests, extract chart points, cache widget data, or pass widget data into the scanner.

Under the no-key constraint, programmatic equity quotes, candles, catalogue search and scanning are unavailable. The app must say so rather than inventing values or quietly using an undocumented endpoint.

### Crypto

The API uses Kraken's public Spot REST endpoints:
- `AssetPairs` for supported-pair discovery.
- `OHLC` for candles.
- `Ticker` for quote snapshots.

No API key or Kraken account is required for these public endpoints. The app currently limits the programmatic crypto universe to USD-quoted pairs returned by Kraken's public pair catalogue. Kraken's OHLC endpoint returns at most 720 recent candles; ChromeChart requests and returns no more than 500.

## Source and quality metadata

Every response should distinguish:
- Source exchange/provider.
- Instrument symbol and quote currency.
- Source candle timestamp versus API receipt time.
- Whether data is live snapshot, candle history, delayed, or unavailable.
- Upstream errors and missing records.

Reject malformed or impossible OHLC records. Do not fill gaps with invented values. Do not describe public access as a licence for unrestricted commercial redistribution; follow the source's applicable terms.

## Prohibited fallbacks

Do not add:
- Undocumented Yahoo Finance endpoints or scraping.
- TradingView widget data extraction.
- Stooq automation that depends on CAPTCHA/API-key gates.
- Credentialed free tiers, trial accounts or paid feeds.
- A key-based service hidden behind a server-side proxy.

## Release gates

Before claiming broader market coverage, confirm that the source is public, works without credentials, permits the intended display/use, has adequate history and rate limits, and can be validated automatically. If a market cannot meet these conditions under the strict constraint, leave it as display-only or unavailable.

## Index data

Hosted index charts remain display-only. The Kraken crypto adapter does not provide equity index pricing. Do not route index symbols through the crypto endpoint.
