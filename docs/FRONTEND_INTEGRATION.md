# Frontend and API integration

The React application uses the existing FastAPI API. It does not maintain a second copy of business data in the browser.

## Local setup

From `frontend/`, copy `.env.example` to `.env` and set `VITE_API_BASE_URL` to the backend origin, for example `http://localhost:8000`. The shared HTTP client appends `/api/v1` to business requests and uses the root health paths for readiness checks. Restart Vite after changing environment variables.

The API must allow the frontend origin through `CORS_ORIGINS`. For local development, the root `.env.example` includes the Vite origins on port 5173. Configure the backend authentication secret and start the database services using the existing setup instructions in [SETUP_GUIDE.md](SETUP_GUIDE.md).

## Session and dataset scope

Login exchanges credentials at `POST /api/v1/auth/login`, keeps the short-lived bearer token in memory, then loads the user from `GET /api/v1/auth/me`. The backend does not expose a token-refresh endpoint, so a page reload requires signing in again. Logout and a protected-request 401 clear the token and active dataset selection. The browser never stores credentials or access tokens.

Only the selected dataset UUID is stored in session storage. On login, it is checked against datasets returned by the authenticated dataset list API before use. If browser storage is disabled, dataset selection still works for the current app session but defaults to the first accessible dataset after refresh.

Every business service is called through the shared HTTP client, includes the active dataset UUID in dataset-scoped paths, and sends the bearer token and a request correlation ID. Changing datasets remounts the active screen so data from the previous dataset is not retained in the new view.

## Connected screens

| Screen | Backend data and actions |
| --- | --- |
| Overview | Dataset analytics, risk distribution, graph overview, cases, readiness, analysis job submission/list/detail/cancel |
| Transactions | Paginated transactions and accounts, account create/update/detail, supported filters and sorting, CSV import submission/history/results, synthetic-data generation |
| Network graph | Graph overview, searched accounts, bounded incoming/outgoing/both neighborhood, amount/currency/time filters, account and transaction details, bounded paths |
| Findings and alerts | Paginated findings, category/severity/status filters, evidence detail, supported lifecycle and investigator assignment |
| Risk analysis | Persisted risk summary/distribution, account analytics and risk, ML model metadata, anomaly findings |
| Investigation cases | Case list/create/update/archive/assignment, account/finding links, notes and revisions, assignments, timeline |
| Reports and export | Backend-generated case PDF and evidence CSV downloads |

Monetary API values remain decimal strings. The dashboard converts a volume to a JavaScript number only for Recharts visualization; the exact backend string is shown alongside it. Graph edges use persisted transaction UUIDs, so separate transactions between the same accounts remain distinct.

## Workflow behavior and accessibility

- Graph exploration remains bounded by the backend neighborhood and path limits. The canvas is paired with a keyboard-operable account and transaction list (up to the first 100 entries from the returned neighborhood), account and transaction detail inspectors, filter reset, retry controls, and supported date/currency/amount filters. Account UUIDs identify nodes; transaction UUIDs identify edges.
- Case lists submit status, priority, and category filters to the API. Case creation, edits, assignment, evidence links, notes, and exports report confirmed success or API errors. Assignee/account/finding reference fields validate UUID shape before sending requests. The API has no user directory, so investigators must obtain an assignee UUID through an existing administrative channel.
- Finding references open account or transaction records fetched from the selected dataset. The detector selector and text search remain explicitly scoped to the loaded page because those are not backend filters. Finding actions follow the current role checks and refresh persisted details after a successful response.
- Transaction and CSV workflows show backend import job status, accepted/rejected/skipped/duplicate counts, and row errors. The UI does not display made-up upload progress. Transaction filters can be cleared together; transaction/account detail requests are discarded when the selected dataset changes.
- Dataset/filter changes hide data returned for a previous request while a new request loads. Requests are cancelled on unmount or selection changes. Modals support initial focus, Escape dismissal, and focus return. The mobile navigation can also be closed with Escape and marks its active page for assistive technology.
- Empty datasets have an onboarding path into imports and sample data. Dashboard refresh reloads dataset analytics, risk, graph totals, cases, and analysis jobs together. Currency totals remain separate and exact decimal strings remain authoritative.

## Local development and checks

From `frontend/`, run `npm run dev` to start Vite, `npm test` for the mocked frontend regression suite, and `npm run build` for TypeScript and production bundling. Start the existing backend and development PostgreSQL/Redis services using [SETUP_GUIDE.md](SETUP_GUIDE.md); set `VITE_API_BASE_URL` in `frontend/.env` to the backend origin and sign in with an existing user. The UI expects the versioned endpoints listed in the Connected screens table and never substitutes local demo data for missing API results.

## Backend capabilities the interface does not invent

- The API has no global search, notification feed, user directory, or general dashboard report endpoint. Those header controls stay disabled. Case and finding assignment accepts a known investigator UUID.
- The finding list API filters category, severity, status, risk level, assignment, and dates, but not detector name or account ID. The interface’s detector selector is limited to the currently loaded page; the API does not provide a server-side detector/account filter.
- Risk APIs do not currently provide ranked top accounts, risk history, or a time series. Risk scores are displayed as scores, not probabilities.
- CSV import uses the backend’s job and row-result response. File selection is only local validation; import status is shown after an API response. Upload progress is not reported by the backend/API contract.
- Analysis status is refreshed with bounded polling while the page is visible. No websocket or push notification API is available.
- Graph canvas hit testing is pointer based; keyboard users use the adjacent neighborhood lists for account and transaction selection. The account type color palette has explicit styling for common `business`, `merchant`, and `individual` values; unknown values use the neutral default.

## Verification boundaries

The frontend tests mock the HTTP boundary for deterministic component tests. Run `npm test` and `npm run build` from `frontend/`. Backend regressions run from `backend/` with `pytest -q`, `ruff check .`, and `python -m compileall -q app alembic run.py tests`.

To verify actual requests, start the isolated MuleTrace PostgreSQL and Redis services, apply migrations, start the backend and worker, then run the Vite app. Do not point integration tests at an important development database; use an isolated test database.
