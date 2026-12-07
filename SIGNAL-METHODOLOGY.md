# ChromeChart analysis methodology

## Data scope

The interface separates human-readable chart display from permitted programmatic market data.

- Global equities: when the authorized Xignite provider, catalogue and instrument mappings pass backend readiness checks, ChromeChart requests provider candles and renders them with Lightweight Charts. If that path is not ready, the TradingView hosted Advanced Chart widget is shown as a display-only fallback. Widget data is never scraped, cached, or used by the scanner.
- Digital assets: the ChromeChart API uses Kraken public OHLC and ticker endpoints for configured USD pairs. Public endpoints do not require an account; commercial display and redistribution rights must still be checked for the intended deployment.
- Global equity quotes, candles and scanner calculations remain gated behind the licensed provider and verified exchange/instrument mappings. The former unofficial Yahoo Finance fallback has been removed.
- No Twelve Data API key is required for the current display-widget and Kraken paths. Licensed global equity data requires a provider account and contract.

TradingView widgets are display-only and do not provide an API for retrieving their chart data. They must not be used as input to the ChromeChart scanner or other machine-driven calculations.

## Data validation

Provider candles are normalized and sorted by source timestamp. Duplicate timestamps are collapsed, and records with non-finite OHLC values, non-positive prices, negative volume, or inconsistent high/low ranges are rejected. These checks catch malformed records; they do not establish market-data accuracy, freshness, or exchange correctness.

## Indicators and chart references

- Candlesticks and volume: provider OHLCV records.
- EMA 20: exponential moving average of closing prices, overlaid on the chart.
- RSI 14: Wilder-style relative-strength calculation.
- Scanner EMA 20 and EMA 50: trend alignment checks.
- MACD histogram: EMA(12) minus EMA(26), compared with its EMA(9) signal line.
- Relative volume: the evaluated candle's volume divided by the average volume of the preceding 20 completed candles.
- Swing references: simple five-bar local pivot checks over the recent chart window.
- Order-block candidates: heuristic candle/displacement conditions, not verified institutional order flow.

## Scanner classification

The scanner uses the second-to-last returned daily candle as its evaluated candle, excluding the newest candle because it may still be forming. At least 60 completed candles are required.

Five conditions are checked for each direction.

Bullish conditions:
1. Evaluated close > EMA 20 > EMA 50.
2. RSI 14 is between 52 and 68.
3. MACD histogram is above zero.
4. Relative volume is at least 1.05.
5. Evaluated close is above the preceding close.

Bearish conditions use the inverse trend alignment, RSI between 32 and 48, negative MACD histogram, the same relative-volume threshold, and a close below the preceding close.

A direction is labelled BULLISH or BEARISH only when at least four of its five conditions pass and its score exceeds the opposite direction. Otherwise the result is MIXED. The displayed checks value is the larger condition count out of five.

The table's last price and percentage change are based on the evaluated completed candle, not the newest potentially forming candle. The chart itself continues to display all provider-returned candles.

These labels are descriptive classifications of historical price data. They are not probabilities, confidence scores, forecasts, recommendations, or evidence of a profitable strategy. No level of accuracy or reliability is guaranteed.

## Operational limitations

- Public data endpoints can change, throttle requests, or return gaps; commercial display rights for Kraken data have not been confirmed.
- The crypto universe is limited to configured Kraken USD pairs.
- The scanner covers the configured symbol universe, not every security on every exchange.
- Global equity scanning requires provider entitlements and verified mappings for each requested instrument.
- The Render free service can spin down when idle; first requests may be delayed.
- Browser-local preferences are not synchronized across devices.
- The application does not connect to brokerage accounts or execute transactions.

## Validation required before any predictive claim

A proper research evaluation would require a pre-registered methodology, point-in-time universe data, survivorship-bias controls, corporate-action adjustments, walk-forward testing, realistic transaction costs and slippage, benchmark comparisons, and an untouched out-of-sample period. Results should include sample sizes and uncertainty. ChromeChart currently does not claim to have completed that validation.
