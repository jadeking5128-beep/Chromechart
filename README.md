# ChromeChart

ChromeChart is a browser-based market-structure research terminal with a monochrome ChromeDisk identity.

**Production:** https://chromechart.vercel.app  
**Market-data API:** https://chromechart-api.onrender.com  
**Repository:** https://github.com/jadeking5128-beep/Chromechart

## Interface

- Chrome/silver monochrome identity; green and red are reserved for chart movement.
- Responsive market overview, breadth display, symbol search, chart, scanner, and sector proxy view.
- Candlesticks, volume, EMA 20, RSI 14, swing references, and heuristic order-block candidates.
- India and supported digital-asset market modes.
- Configured symbol universe with symbol search; this is not a complete exchange listing.

## Market data

The frontend calls the Render API service. No API key is required by the current implementation.

| Market | Source | Important limitation |
| --- | --- | --- |
| Indian equities | Yahoo Finance public chart endpoint | Unofficial; may be delayed, incomplete, throttled, or unavailable. Not licensed NSE/BSE real-time data. |
| Digital assets | Kraken public spot market-data REST endpoints | Supported USD pairs only; public endpoints have no API key requirement, but availability and reuse terms are provider-controlled. |

Public endpoints are not guaranteed feeds. Do not describe the data as exchange-certified or universally real-time. Kraken's public endpoints are accessible without an account or API key, but that does not establish permission for commercial redistribution. Obtain written confirmation of data-display rights before a public commercial launch. Public data access does not automatically grant redistribution or commercial display rights.

## Architecture

- `index.html`: single-page frontend and chart interface.
- `api-server/server.js`: Node.js API proxy hosted on Render.
- `api-server/package.json`: API service scripts.
- `SIGNAL-METHODOLOGY.md`: exact scanner and indicator methodology.

Render service commands:

```sh
npm --prefix api-server install --omit=dev
npm --prefix api-server start
```

The service uses Render's `PORT` variable. `ALLOWED_ORIGINS` can override the default CORS allowlist.

## Local development

1. Serve the repository root with any static HTTP server.
2. Start the API service with `npm --prefix api-server start`.
3. For local browser access, add the local frontend origin to the API service's `ALLOWED_ORIGINS` setting.
4. Open the frontend through the local static server.

The API service may sleep on Render's free plan; the first request after inactivity can take longer.

## Research disclaimer

ChromeChart is an educational market-data visualization and research interface. Its classifications are simple descriptive heuristics, not predictions, probabilities, or recommendations. It does not connect to brokerage accounts or execute transactions. No accuracy, completeness, latency, or availability is guaranteed.

See [SIGNAL-METHODOLOGY.md](SIGNAL-METHODOLOGY.md) for the implemented calculations and validation limitations.
