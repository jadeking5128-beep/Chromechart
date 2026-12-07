# ChromeChart public-data API

The API runs in strict no-key mode. It uses no market-data credentials, database credentials, paid data provider, or subscription.

## Public source

- Kraken Spot public REST API: AssetPairs, OHLC and Ticker.
- Kraken public market-data endpoints do not require an API key or account.
- The application limits crypto charts and programmatic scanner data to Kraken USD-quoted spot pairs.
- The hosted TradingView widget is loaded by the browser for equity/index chart display only. The API never retrieves, scrapes or processes widget data.

## Runtime configuration

Optional:
- `PORT`: Render's assigned listening port.
- `ALLOWED_ORIGINS`: comma-separated frontend origins.

No other environment variables are needed. Do not add provider tokens, Supabase credentials, or API-key settings.

## Routes

- `GET /api/health`: service health and source mode.
- `GET /api/market/status`: no-key source and capability status.
- `GET /api/crypto/pairs?limit=250`: discover available USD spot pairs.
- `GET /api/crypto/pairs?q=BTC`: filter the pair catalogue.
- `GET /api/search?market=crypto&q=BTC`: crypto symbol search.
- `GET /api/series?market=crypto&symbol=BTCUSD&interval=1d&outputsize=300`: normalized OHLCV candles.
- `GET /api/quote?market=crypto&symbol=BTCUSD`: ticker snapshot.
- `GET /api/quotes?market=crypto&symbols=BTCUSD,ETHUSD`: up to ten ticker snapshots.
- `GET /api/catalog/status`: confirms that no external catalogue service is configured.

Equity series and quote routes return an explicit unavailable response. This prevents the scanner from treating hosted widget data as an API feed.

## Data validation and limits

The Kraken adapter:
- Resolves display symbols against the live public AssetPairs catalogue.
- Normalizes Kraken's XBT and XDG aliases to BTC and DOGE for display.
- Rejects invalid OHLC values and impossible high/low ranges.
- Removes duplicate candle timestamps and sorts ascending.
- Preserves source candle timestamps and marks quote receipt time separately.
- Caches pair metadata, candles and ticker snapshots for bounded periods.
- Uses request timeouts and a per-client API rate limit.

Kraken's OHLC endpoint provides at most 720 recent candles. ChromeChart returns at most 500 per request. Supported intervals are explicitly mapped in `providers/kraken.js`.

## Development

```sh
npm test
npm start
```

The service has no order-placement, account, wallet, or brokerage routes.
