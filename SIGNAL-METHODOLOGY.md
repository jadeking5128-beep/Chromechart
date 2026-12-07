# ChromeChart signal methodology

## Scope of the current preview

The terminal currently reads public Binance spot OHLCV candles for the listed crypto pairs. It is not a global equities, FX, or index feed. It does not connect to an exchange account, place orders, or provide trade execution.

## Indicators

- EMA 20 and EMA 50: short/medium trend alignment.
- RSI 14: momentum regime.
- MACD histogram (12, 26, 9): momentum direction.
- ATR 14: volatility context.
- Relative volume: current candle volume compared with the preceding 20 candles.

## Detector rules

A bullish setup requires at least four of these five checks:
1. Close > EMA 20 > EMA 50.
2. RSI between 52 and 68.
3. MACD histogram above zero.
4. Current volume at least 1.05 times the average volume of the preceding 20 candles.
5. Current candle closes above the previous candle.

A bearish setup uses the inverse trend, RSI 32–48, negative MACD histogram, the same relative-volume threshold, and a close below the previous candle. Otherwise the state is neutral.

The displayed score is the number of matching conditions out of five. It is not a probability, expected return, or calibrated confidence score.

## Historical direction check

The preview evaluates generated non-neutral setups against the direction of the close ten candles later. Only observations with a full ten-candle outcome are counted. This is a small-sample diagnostic, not a full strategy backtest. It does not model fees, spread, slippage, liquidity, order fills, funding, or regime changes. It should not be interpreted as evidence that the detector is profitable or predictive.

## Reliability controls and limitations

- The application checks that the response contains sufficient numeric candle data before calculating indicators.
- The volume baseline excludes the current candle to avoid diluting the comparison.
- The historical check uses only candles that have already completed the ten-candle evaluation horizon.
- The current live candle may still be forming; its signal can change before close.
- Data availability and latency depend on Binance's public API and the user's network.
- The detector is deterministic technical analysis, not machine learning and not a guarantee of accuracy.

## Next validation work

Before describing any output as statistically reliable, build a proper walk-forward test across multiple market regimes and symbols, include realistic costs and slippage, prevent parameter tuning on the test set, report sample sizes and confidence intervals, and compare against simple baselines. Keep a separate untouched out-of-sample period.