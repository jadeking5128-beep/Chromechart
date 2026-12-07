# ChromeChart analysis methodology

## Data scope

- **Crypto:** programmatic candles and ticker snapshots from Kraken public Spot REST endpoints, limited to USD-quoted pairs listed by Kraken.
- **Equities and indices:** hosted TradingView chart widget for display only. No widget data is scraped or passed to the scanner.
- **No-key policy:** no market-data API keys, subscriptions, trials or credentialed free tiers are used.

The Kraken OHLC endpoint provides at most 720 recent candles. The API returns up to 500 normalized candles. Intraday and historical availability is determined by Kraken and the selected interval.

## Data validation

Candle rows are normalized and sorted by source timestamp. Duplicate timestamps are collapsed. Records with non-finite OHLC values, non-positive prices, negative volume, or inconsistent high/low ranges are rejected. This detects malformed records; it does not prove the source price is accurate or complete.

## Indicators

- Candlesticks and volume: source OHLCV records.
- EMA 20: exponential moving average of closing prices.
- RSI 14: Wilder-style relative-strength calculation.
- Scanner EMA 20 and EMA 50: trend alignment checks.
- MACD histogram: EMA(12) minus EMA(26), compared with its EMA(9) signal line.
- Relative volume: evaluated candle volume divided by the average volume of the preceding 20 completed candles.
- Swing references: simple five-bar local pivot checks over the recent chart window.
- Order-block candidates: heuristic candle/displacement conditions, not verified institutional order flow.

## Scanner classification

The scanner uses the second-to-last returned daily candle as its evaluated candle, excluding the newest candle because it may still be forming. At least 60 completed candles are required.

Bullish conditions:
1. Evaluated close > EMA 20 > EMA 50.
2. RSI 14 is between 52 and 68.
3. MACD histogram is above zero.
4. Relative volume is at least 1.05.
5. Evaluated close is above the preceding close.

Bearish conditions use inverse trend alignment, RSI between 32 and 48, negative MACD histogram, the same relative-volume threshold, and a close below the preceding close.

A direction is labelled BULLISH or BEARISH only when at least four of its five conditions pass and its score exceeds the opposite direction. Otherwise it is MIXED.

These are descriptive classifications of historical price data. They are not predictions, probabilities, confidence scores, recommendations, or evidence of a profitable strategy. No accuracy or reliability level is guaranteed.

## Operational limitations

- The scanner uses a small configured crypto watchlist; dynamic pair discovery is for chart selection and search, not an exhaustive market-wide scan.
- Kraken USD spot pairs only; other quote currencies are not included in the scanner universe.
- Kraken controls public endpoint availability, rate limits and candle history.
- Equity and index charts are hosted-widget display only and are not scanned.
- The Render free service may spin down when idle; the first request after inactivity can take longer.
- The application does not connect to brokerage accounts or execute transactions.

## Validation required before predictive claims

A proper evaluation requires a pre-registered methodology, point-in-time universe data, survivorship-bias controls, corporate-action adjustments where applicable, walk-forward testing, realistic transaction costs and slippage, benchmark comparisons, and an untouched out-of-sample period. ChromeChart does not claim to have completed this validation.
