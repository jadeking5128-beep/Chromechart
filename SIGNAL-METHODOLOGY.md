# ChromeChart market analysis methodology

## Data scope

ChromeChart uses Twelve Data as its market-data provider for supported global equities and ETFs, plus index instruments returned by the provider's symbol search. The application does not claim that every global listing is available on every plan or that every available instrument has real-time data. Exchange entitlements, market sessions, delays, and redistribution permissions vary by plan and venue.

The frontend calls the ChromeChart API service. The Twelve Data API key is held server-side as `TWELVE_DATA_API_KEY`; it must never be placed in browser code or committed to GitHub.

## Chart intervals

Supported UI intervals are 15 minutes, 1 hour, 4 hours, 1 day, 1 week, and 1 month. The backend validates intervals before forwarding requests. Timestamps are requested in UTC and normalized before chart rendering.

## Indicators

- EMA 20 and EMA 50: short/medium trend alignment.
- RSI 14: momentum regime.
- MACD histogram (12, 26, 9): momentum direction.
- ATR 14: volatility context.
- Relative volume: current bar volume compared with the preceding 20 bars.

## Detector rules

The detector evaluates the last confirmed candle (the second-to-last returned bar) to reduce the risk of displaying a signal based on a still-forming candle.

A bullish configuration requires at least four of these five checks:
1. Close > EMA 20 > EMA 50.
2. RSI between 52 and 68.
3. MACD histogram above zero.
4. Current volume at least 1.05 times the average volume of the preceding 20 bars.
5. Current candle closes above the previous candle.

A bearish configuration uses the inverse trend, RSI 32–48, negative MACD histogram, the same relative-volume threshold, and a close below the previous candle. Otherwise the state is neutral.

The displayed score is a count of matching conditions. It is not a probability, expected return, confidence interval, or recommendation.

## Historical direction diagnostic

The terminal checks whether non-neutral configurations matched the direction of the close ten bars later. It only counts observations with a complete ten-bar outcome. The display suppresses the percentage until at least 30 observations are available.

This is a descriptive diagnostic, not a validated strategy backtest. It does not model commissions, spread, slippage, liquidity, order fills, corporate actions, taxes, survivorship bias, or changing market regimes. It must not be presented as evidence of profitability or predictive accuracy.

## Reliability and operational controls

- Provider requests are made by the backend; API credentials are not exposed to the browser.
- Responses are cached briefly to reduce repeated API usage.
- The backend validates symbols, intervals, catalog filters, and request sizes.
- The backend applies basic per-IP request throttling and explicit CORS origin allowlisting.
- Provider errors and quota limits are surfaced to the interface rather than replaced with fabricated prices.
- The screener only scans the user's saved watchlist (up to ten symbols per batch) to keep API usage bounded.
- Watchlists and one saved chart configuration are stored locally in the current browser; they are not cross-device synced.
- The app does not connect to brokerage accounts or place orders.

## Further validation required

Before describing any detector as statistically reliable, run a walk-forward evaluation across multiple symbols and market regimes, include realistic costs and slippage, avoid parameter tuning on the test period, account for survivorship and corporate actions, compare against simple baselines, and report sample sizes and uncertainty. Preserve a separate untouched out-of-sample period.
