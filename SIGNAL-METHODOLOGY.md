# ChromeChart analysis methodology

## Data scope

The production interface requests OHLCV data from the ChromeChart API hosted on Render.

- Indian equities: Yahoo Finance public chart endpoint. Data may be delayed, rate-limited, incomplete, or unavailable. This is not an official NSE/BSE real-time feed.
- Digital assets: Binance public market-data endpoints for supported USDT pairs.
- No API key is required by the current public-endpoint implementation.

The providers' public endpoints are not guaranteed service-level feeds and may change or restrict access. The app does not claim complete coverage of every listed security or licensed real-time exchange data.

## Indicators currently displayed

- Candlesticks and volume: provider OHLCV records.
- EMA 20: exponential moving average of closing prices.
- RSI 14: Wilder-style relative-strength calculation.
- Day/window high and low: derived from the candles loaded for the selected interval.
- Swing references: simple five-bar local pivot checks over the recent chart window.
- Order-block candidates: heuristic candle/displacement conditions, not verified institutional order flow.

## Scanner classification

The current scanner uses a deliberately simple three-state heuristic:

- Bullish bias: at least 25 closes are available, the latest close is above EMA 20, and RSI 14 is at least 55.
- Bearish bias: at least 25 closes are available, the latest close is below EMA 20, and RSI 14 is at most 45.
- Mixed: all other cases.

The displayed percentage change is calculated from the last two returned closes. The scanner's latest candle may still be forming, depending on the instrument and interval.

These labels are descriptive classifications of historical price data. They are not probabilities, confidence scores, forecasts, recommendations, or evidence of a profitable strategy. No level of accuracy or reliability is guaranteed.

## Operational limitations

- Public data endpoints can change, throttle requests, or return gaps.
- The scanner covers the configured symbol universe, not every security on NSE/BSE.
- Search results depend on the public symbol-search provider.
- The Render free service can spin down when idle.
- Browser-local preferences are not synchronized across devices.
- The application does not connect to brokerage accounts or execute transactions.

## Validation required before any predictive claim

A proper research evaluation would require a pre-registered methodology, point-in-time universe data, survivorship-bias controls, corporate-action adjustments, walk-forward testing, realistic transaction costs and slippage, benchmark comparisons, and an untouched out-of-sample period. Results should include sample sizes and uncertainty. ChromeChart currently does not claim to have completed that validation.
