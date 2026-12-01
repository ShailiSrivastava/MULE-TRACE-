# MuleTrace detection, risk, ML, and cases

This note describes the code in the current MuleTrace repository and what the running India demo actually produced. Rule findings and risk scores are investigative prioritization signals; they are not proof of financial crime or probabilities.

## What the running demo shows

The screenshots are from the authenticated frontend and the persisted `India Demo 1 - Multi-hop Flow (INR)` dataset:

- Risk Analysis: 2 persisted findings, 3 affected and assessed accounts, 0 unscored accounts. Both findings are medium-severity `multi_hop_movement` findings.
- Investigation Cases: 0 matching cases. No case was created for this screenshot.
- ML status: no model metadata and no ML anomaly findings are registered for this dataset.

The other India sample, `India Demo 2 - Circular Flow (INR)`, has 3 persisted findings: 2 medium multi-hop findings and 1 high directed-cycle finding. These are synthetic examples.

## Rule-based detection

The analysis job builds a transaction `MultiDiGraph`; each stored transaction remains a distinct directed edge, including parallel transfers. The detection orchestrator runs the configured detectors and persists finding explanations and transaction-level evidence.

The multi-hop detector searches bounded paths in the configured time window. It filters edges by timestamp and optional currency-specific minimum amounts, excludes direct source-to-target edges so a path includes an intermediary, requires transfers to be chronological, and stores account IDs, transaction IDs, amounts, currencies, and timestamps as evidence. The implementation is in [`multi_hop.py`](../backend/app/detection/multi_hop.py) and reuses the bounded graph search in [`graph/paths.py`](../backend/app/graph/paths.py).

The circular-movement detector enumerates directed cycles within configured length and time limits. It considers the actual transaction choices for each edge, so parallel transfers are not collapsed. Its evidence includes the closed account path and transaction sequence. See [`circular_movement.py`](../backend/app/detection/circular_movement.py).

Representative bounded-path call from the multi-hop detector:

```python
result = find_bounded_paths(
    pair_graph,
    source,
    target,
    max_hops=settings.maximum_hops,
    max_paths=max(1, result_limit - len(findings)),
    max_expansions=min(
        settings.maximum_expansions_per_pair,
        remaining_expansions,
    ),
)
```

The detector then discards paths whose transaction timestamps go backwards or whose elapsed time reaches the configured window. It records each remaining transaction as evidence rather than storing only an account-to-account relationship.

## Deterministic risk scoring

For each finding, the scorer multiplies a detector weight, category weight, and severity contribution. The defaults include:

| Signal | Detector weight | Severity contribution | Finding score when category weight is 1 |
|---|---:|---:|---:|
| `multi_hop` / medium | 0.65 | 0.40 | 0.260000 |
| `circular_movement` / high | 0.95 | 0.70 | 0.665000 |

The category weight defaults to 1.00 unless configured otherwise. Account scores combine distinct finding signals using a bounded complement-product formula:

```python
remaining = Decimal(1)
for _, signal, _ in sorted(signals, key=lambda item: item[0]):
    remaining *= Decimal(1) - signal
return (Decimal(1) - remaining).quantize(SCORE_QUANTUM)
```

This is implemented in [`risk/scoring.py`](../backend/app/risk/scoring.py); weights and risk-band cutoffs are defined in [`risk/config.py`](../backend/app/risk/config.py). The default bands are low below 0.25, medium below 0.50, high below 0.75, and critical from 0.75 upward.

Worked examples from the synthetic datasets:

- Multi-hop: two distinct 0.26 signals combine to `1 - (1 - 0.26)² = 0.452400`, in the medium band.
- Circular: two 0.26 signals plus one 0.665 signal combine to `1 - (0.74 × 0.74 × 0.335) = 0.816554`, in the critical band.

The scores are deterministic configuration-based risk values, not calibrated likelihoods that an account committed fraud.

## ML and anomaly detection

ML is implemented but opt-in. [`MLAnalysisConfig`](../backend/app/schemas/analysis.py) defaults `enabled` to `False`; the current India demo jobs have no registered model metadata or ML anomaly findings. The Risk Analysis page displays that empty state. Do not present the rule findings above as ML output.

If enabled in an analysis submission, the pipeline can select:

- **Isolation Forest**: default 100 trees, contamination 0.1, random seed 42; the implementation negates `score_samples` so larger raw values mean more anomalous, and maps scikit-learn's `-1` prediction to `ANOMALY`.
- **Local Outlier Factor**: novelty mode with default 20 neighbors; it needs at least 21 samples at that default.
- **K-Means**: default 3 clusters; anomaly indication is based on distance to a cluster center above the configured training-distance quantile (default 0.95).

Feature extraction is cutoff-aware and excludes synthetic ground-truth labels. It builds account and transaction vectors from activity counts over time windows, unique counterparties, graph degree/centrality, currency-separated amount aggregates, transaction amount, and amount comparisons to sender/receiver history. The feature schema is in [`ml/features.py`](../backend/app/ml/features.py).

Preprocessing uses median imputation, optional missing-value indicators, and numeric scaling. It fits these transforms on the training vectors and reuses them for inference. The orchestration pattern is:

```python
preprocessor = FeaturePreprocessor(config)
matrix = preprocessor.fit_transform(training_vectors)
estimator.fit(matrix)

# At inference time, reuse the fitted transform; do not refit it.
matrix = fitted.preprocessor.transform(vectors)
scores = fitted.estimator.predict_scores(matrix)
```

See [`ml/orchestrator.py`](../backend/app/ml/orchestrator.py), [`ml/preprocessing.py`](../backend/app/ml/preprocessing.py), and [`analysis/pipeline.py`](../backend/app/analysis/pipeline.py). Predictions include raw and normalized anomaly scores, labels, feature values, related account/transaction references, and feature-deviation explanations. They are not probabilities. The algorithm implementations are [`isolation_forest.py`](../backend/app/ml/isolation_forest.py), [`local_outlier_factor.py`](../backend/app/ml/local_outlier_factor.py), and [`clustering.py`](../backend/app/ml/clustering.py).

## Investigation cases

Cases are a human-managed investigation workflow, separate from automatic rule detection. The list/create APIs are dataset-scoped; write access is restricted to investigators and administrators, and the service checks dataset ownership. A case can be linked to accounts and findings, assigned, annotated, and exported. Creating one records an audit event. See [`api/cases.py`](../backend/app/api/cases.py), [`services/cases.py`](../backend/app/services/cases.py), and [`schemas/cases.py`](../backend/app/schemas/cases.py).

The current India Multi-hop screenshot shows an empty case queue. No case was created or linked to a finding as part of this capture. The **New case** button is available to an authorized user, but a real case should only be created after an investigator decides to open one.

## Screenshots

- [Risk Analysis](demo/screenshots/india-multihop-risk-analysis.jpg)
- [Investigation Cases](demo/screenshots/india-multihop-cases.jpg)
- [ML model/anomaly status](demo/screenshots/india-multihop-ml-status.jpg)
