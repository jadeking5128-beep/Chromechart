# ChromeChart Christmas Delivery Plan

**Deadline:** December 24, 2026 (IST)  
**Feature-complete target:** December 20  
**Release candidate:** December 21–23  
**Status at baseline:** IN PROGRESS — not release-ready  
**Canonical owner:** Morning engineering session  
**Repository:** https://github.com/jadeking5128-beep/Chromechart  
**Production references in README:** https://chromechart.vercel.app · https://chromechart-api.onrender.com

## 1. Verified baseline (December 8, 2026)

- Repository identity verified by repository metadata, remote URL, README product identity and deployment references. Exact repo: `jadeking5128-beep/Chromechart`.
- Default branch: `main`; baseline commit: `f4a22cec8bbdddfc1855de4c72c326a6e8fbb561`.
- Repository is public; connected GitHub account has admin/push permission. Branch protection is **not enabled**. Keep focused commits and review discipline; do not force-push.
- Root is a static browser application (`index.html`, ~58 KB) with supporting CSS/JS files. API is a separate Node service under `api-server/`; there is no root `package.json` or root build command.
- API package requires Node >=20; scripts: `npm start`, `npm test`. Render start command documented as `npm --prefix api-server start`.
- Market-data policy is explicitly no-key/no-paid-subscription/no-trial. Crypto programmatic data uses Kraken public Spot REST (AssetPairs, OHLC, Ticker), limited to Kraken USD spot pairs. Equities and indices are hosted TradingView chart display only; widget data is not extracted and equities are not scanned.
- API routes documented/implemented: health, market status, pair discovery, crypto search, series, quote(s), catalogue status. No brokerage/order execution routes.
- Technical indicators documented: EMA20/50, RSI14, MACD histogram, relative volume, candle direction; scanner uses a small configured crypto watchlist, not all Kraken pairs or all markets. Swing references and order-block candidates are heuristics.
- Existing automated quality workflow: `.github/workflows/quality.yml` runs Node syntax checks and API tests on push/PR to main. Latest observed run for baseline commit (run #68) succeeded. Several immediately preceding runs failed during the recent provider/test migration; run #68 is green, but inspect failure logs if regressions recur.
- API tests currently cover no-key boundaries, symbol aliases, candle normalization/order, interval mapping, API smoke routes, HTTP method rejection, unknown routes and CORS rejection. No browser end-to-end test suite or deployment smoke workflow was found in the inspected baseline.
- GitHub issue list returned no open/closed issue records at baseline.
- Live Vercel and Render status could not be independently verified in this baseline inspection. Treat deployment health as UNKNOWN until directly checked through provider tooling or an authenticated browser request.

## 2. Critical-path risks and owners

| Priority | Risk / evidence | Owner | Exit condition |
|---|---|---|---|
| P0 | Deployed Vercel ↔ Render integration is not yet independently verified | Evening | Production frontend and API health, CORS and representative flows pass |
| P0 | No browser E2E coverage; syntax/API tests do not prove chart workflows | Evening | Automated browser smoke covers market switch, symbol/timeframe selection, chart load, scanner and error states |
| P0 | Public provider semantics need careful validation; quote source timestamp is currently null while response says `delayed: false` | Noon | Timestamp/delay semantics are honest and tests cover upstream failures and stale data |
| P1 | Kraken interval map contains aliases that map to different intervals (e.g. 2m→5m, 90m→60m, 5d→1d); silent timeframe substitution is misleading | Noon | Expose only exact supported intervals or implement/test explicit aggregation |
| P1 | Per-IP in-memory rate-limit map has no cleanup strategy; proxy IP handling and multi-instance behavior need review | Morning + Noon | Bounded/robust limiter design and tests; document limits of per-instance enforcement |
| P1 | Cache and provider error behavior need deterministic tests, including timeout, 429, malformed payload, pair-catalogue failure and duplicate concurrent requests | Noon | Fixture-based tests cover success and failure paths |
| P1 | Large single-file frontend complicates regression isolation; avoid risky rewrite before deadline | Morning + Evening | Modularization only where it reduces a measured critical risk; no broad rewrite |
| P2 | Dynamic Kraken catalogue is broader than the fixed scanner watchlist; coverage must remain explicit | Noon + Evening | UI and docs distinguish selectable pairs from scan universe |

## 3. Dependency graph

1. **Repository/build baseline** → 2. **Market-data contract and provider correctness** → 3. **Scanner calculation correctness** → 4. **Chart and scanner UI integration** → 5. **Production deployment verification** → 6. **Release candidate and acceptance**.

Do not build scanner or UI features against unverified data shapes. Do not infer production status from local tests. Keep public-market data clearly separated from hosted widget display-only data.

## 4. Milestones and acceptance criteria

| Dates (2026) | Milestone | Owner | Acceptance |
|---|---|---|---|
| Dec 8 | Baseline, architecture, roadmap, release blockers | Morning | Verified repository/branch/commands; feature inventory; dependencies; handoffs; risks recorded |
| Dec 9–11 | Provider and data reliability | Noon | Exact provider wiring; pair resolution; timestamps; rate limits; timeouts; cache/error semantics; deterministic provider tests |
| Dec 12–14 | Scanner correctness | Noon | Known-answer tests for EMA, RSI, MACD histogram, relative volume, candle direction; insufficient-history and missing-data handling |
| Dec 15–17 | Primary chart workspace | Evening + Morning | Symbol/timeframe controls, chart/volume/indicator rendering, refresh, loading/empty/error states; no dead controls; scope freeze Dec 17 |
| Dec 18–20 | Complete agreed core product | Evening | Scanner and supported boards/modules complete end-to-end; unsupported market features explicitly unavailable; no fabricated data |
| Dec 21–22 | Integration and hardening | Evening + Morning | Browser smoke, API integration, responsive/keyboard/reduced-motion, security/configuration and performance checks |
| Dec 23 | Release candidate | All | Full regression suite green; critical defects closed; limitations and rollback/recovery notes documented |
| Dec 24 | Final acceptance and release decision | Morning | All critical gates pass; production deployment verified through authorized path; otherwise status remains BLOCKED |

**Scope freeze:** End of December 17. After that, only release-critical fixes, integration, accessibility, security, performance, documentation and acceptance work. Feature-complete means every committed in-scope feature is actually usable; it does not mean every proposed module must be included.

## 5. Definition of done and release gates

A feature is DONE only if its user flow works end-to-end, every visible control has real behavior, relevant tests pass, loading/empty/error states are handled, and evidence is recorded here.

Release-ready requires all of the following:
1. Clean Node install and API test run; syntax/type/lint/build checks that exist in the project pass. Add missing checks only with a justified, maintainable implementation.
2. Scanner formulas match deterministic known-answer fixtures and edge cases; no insufficient-history or missing-value fabrication.
3. Market data uses the verified configured source; provider, pair, currency, source timestamp/receipt timestamp, market session, stale state and upstream failures are represented honestly.
4. Chart and scanner screens work with representative data; symbol/timeframe/filter/navigation controls work; no dead controls or silent fake fallback.
5. Production Vercel frontend ↔ Render API path, CORS, health and representative market routes are checked directly. Local success is not deployment proof.
6. No secrets are committed or logged; input validation, CORS, dependency/configuration and rate-limit risks reviewed.
7. Responsive behavior, keyboard usability and reduced-motion preference verified.
8. Real market coverage, provider limitations/quotas/history, hosted-widget-only boundaries and unresolved noncritical defects documented.

Any failed critical gate means **NOT RELEASE-READY**. Never delete or weaken tests to make a gate green. Never claim an unrun test, unverified deployment or guaranteed accuracy.

## 6. Session contracts and handoff format

- **Morning (08:00):** architecture, critical-path plan, dependency ordering, integration and core blockers. Owns this document. Must read previous handoffs and latest commits before work.
- **Noon (12:30):** provider/data/scanner reliability. Must leave exact API/data contract, tests and known data limitations for evening.
- **Evening (17:30):** chart UX, end-to-end interaction, integration and QA. Must leave a release/defect handoff for the next morning.
- Sessions must not concurrently rewrite the same files. Commit small, coherent, tested changes on the intended branch. Handoff through commits and this document.

Every handoff records: date/session; task; files changed; commit SHA; exact commands/tests and results; live deployment evidence (or UNKNOWN); milestone status; blockers/risks; next exact action.

## 7. Current baseline work log

### December 8 — Morning baseline

- Repository and product identity verified: `jadeking5128-beep/Chromechart`, branch `main`.
- Read README, API README, server, Kraken adapter, public-data boundary tests, smoke tests, quality workflow, global market-data contract and signal methodology.
- Verified latest baseline CI run #68 passed on `f4a22cec`; preceding migration runs included failures. CI does not currently include browser E2E or deployed smoke.
- Verified no GitHub issues returned at baseline.
- Deployment health: UNKNOWN; direct web checks did not return inspectable responses.
- No source code changed and no tests were executed locally during this baseline audit.
- Next exact action: noon session validates Kraken interval semantics, quote freshness metadata and provider failure behavior with deterministic tests; evening session checks the production frontend/API path and adds a browser-level smoke path if feasible.

## 8. Status vocabulary

- **NOT STARTED:** no implementation evidence.
- **IN PROGRESS:** implementation exists but acceptance is incomplete.
- **BLOCKED:** required access/source/dependency unavailable; blocker named.
- **DONE:** feature-level acceptance evidence recorded.
- **RELEASE-READY:** every release gate above has evidence.
- **RELEASED:** authorized production deployment completed and verified.

Never use DONE, RELEASE-READY or RELEASED based on appearance, intention or a successful syntax check alone.
