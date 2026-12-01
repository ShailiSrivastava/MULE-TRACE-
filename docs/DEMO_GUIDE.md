# MuleTrace Demo Guide

## Project overview

MuleTrace is a financial intelligence application for exploring transaction networks, reviewing rule-based findings, and prioritizing investigation work. The web application calls the authenticated `/api/v1` backend. PostgreSQL stores authoritative datasets, accounts, transactions, findings, and risk assessments; analysis jobs use Redis and background workers.

When started with `run-muletrace.bat`, the local demo frontend is available at <http://localhost:5173/>. Sign in with the existing local MuleTrace account. This guide intentionally contains no password or token. Access tokens are held in browser memory and signing out or reloading the tab may require signing in again.

## Selecting a demo dataset

Use the **Active dataset** selector in the application header. Select one of the India examples below. If the selector was already open before the examples were added, close and reopen it or reload the app and sign in again.

All India examples are synthetic. Account and institution identifiers are fictional, country codes are `IN`, and transfers are in `INR`. They do not represent real people, banks, payments, or confirmed criminal activity.

| Dataset | Accounts | Transfers | Graph | Persisted findings | Account risk |
|---|---:|---:|---:|---|---|
| India Demo 1 – Multi-hop Flow (INR) | 3 | 4 | 3 nodes, 4 edges | 2 medium `multi_hop_movement` findings | 3 medium; average score 0.4524 |
| India Demo 2 – Circular Flow (INR) | 3 | 3 | 3 nodes, 3 edges | 2 medium `multi_hop_movement`; 1 high `directed_cycle` | 3 critical; average score 0.816554 |

The original **MuleTrace Synthetic Demo (20 transactions)** remains available: 5 accounts, 20 transactions across EUR and USD, and 95 persisted findings. It is also synthetic.

## Dashboard walkthrough

1. Select an India dataset in **Active dataset**.
2. Wait for the dashboard to finish loading its API data.
3. Point out the active dataset name, account and transaction counts, finding totals, transaction volume by currency, risk distribution, and latest analysis status.
4. Refresh the dashboard only if the view still shows the previous dataset's values.

The API currently reports two findings and a mean account risk score of 0.4524 for the multi-hop example. For the circular example it reports three findings and a mean account risk score of 0.816554. These are outputs of the current detection and risk configuration, not universal fraud probabilities.

## Network graph walkthrough

1. Open **Network Graph** and confirm the active dataset name.
2. The graph view is bounded. Use **Find account by external ID** and **Find account** to load an account neighborhood, then select **Fit graph**.
3. Click a node or transaction edge to inspect its persisted account or transaction details.
4. Explain that parallel edges are separate transactions and arrow direction represents sender to receiver.

For the multi-hop example, the three account identifiers are `syn-20261125-acct-000000`, `syn-20261125-acct-000001`, and `SYN-IN-RAPID-003`. The persisted transfers are four INR transfers of 950 each: account 000000 to 000001, back to 000000, again to 000001, then from 000001 to `SYN-IN-RAPID-003`.

For the circular example, the transfers form `syn-20261126-acct-000000` → `syn-20261126-acct-000001` → `syn-20261126-acct-000002` → `syn-20261126-acct-000000`. Each transfer is INR 410.

## Findings and alerts walkthrough

1. Open **Findings & Alerts** and confirm the active dataset in the page heading.
2. Review the finding category and severity. Finding records are persisted results returned by the backend.
3. Open a finding to inspect its explanation, affected accounts, transaction references, time window, and evidence.
4. Explain that a finding is an investigative lead. It is not a determination that a person committed a crime.

The multi-hop dataset currently has two medium-severity findings in category `multi_hop_movement`. The circular dataset has two medium multi-hop findings and one high-severity `directed_cycle` finding. Use the finding detail shown by the running app for transaction and account evidence; do not add or infer evidence that is not present there.

## Risk, cases, and ML

The [Risk Analysis screen](demo/screenshots/india-multihop-risk-analysis.jpg) shows persisted risk assessments and finding contributions. These scores are deterministic prioritization values, not fraud probabilities. The [Cases screen](demo/screenshots/india-multihop-cases.jpg) currently shows no cases for India Demo 1; cases are opened by authorized investigators, not automatically by the detectors. The [ML status screen](demo/screenshots/india-multihop-ml-status.jpg) shows no model metadata or anomaly findings for that dataset because ML is opt-in and was not enabled for this demo analysis. For the scoring formula, detection rules, implemented ML algorithms, and representative source snippets, see [Detection, risk, ML, and cases](DETECTION_RISK_ML_CASES.md).

## Suggested 5–7 minute presentation script

1. **Introduce MuleTrace (30 seconds).** “MuleTrace helps investigators examine transaction networks and review explainable detection leads.”
2. **Open the dashboard (40 seconds).** Select India Demo 1 and show the active dataset, account and transaction totals, findings, INR volume, risk distribution, and completed analysis.
3. **Explore the multi-hop graph (60 seconds).** Find an account, fit the graph, and follow the directed INR transfers. Point out that the repeated account-to-account payments remain separate edges.
4. **Explain the multi-hop findings (45 seconds).** Open one finding and show its actual account and transaction evidence. State that this synthetic scenario produced two medium multi-hop findings.
5. **Switch to the circular dataset (30 seconds).** Confirm the dataset name and its three accounts and three INR transfers.
6. **Show the circular graph and alert (75 seconds).** Trace the three directed transfers back to the starting account, then open the high-severity directed-cycle finding and review its persisted evidence.
7. **Close with workflow scope (45 seconds).** Mention that risk analysis, cases, and reports are available in the application. Open those areas only to show data that is actually present; this demo does not seed investigation cases.

This sequence is approximately 5 minutes and 25 seconds, plus time for loading or questions.

## Expected results and limitations

- The India examples have been checked through the running development API. Their account, transaction, graph, finding-category, severity, and risk counts above reflect stored API responses.
- Detection and risk results depend on the current analysis configuration. The multi-hop sample is named for the flow it demonstrates; its current findings are `multi_hop_movement`, not `rapid_transfer_chain`.
- ML analysis was disabled for these demo runs. Do not present these datasets as having ML anomaly findings or model results.
- Synthetic findings demonstrate application behavior only and do not establish that real-world fraud occurred.
- No investigation cases were seeded for these examples. Do not imply that case records already exist.
- Actual browser screenshots of both India demo datasets are saved under [`demo/screenshots/`](demo/screenshots/README.md). They show the dashboard, graph, and persisted finding detail for each dataset.
