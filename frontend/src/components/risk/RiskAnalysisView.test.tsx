import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RiskAnalysisView } from './RiskAnalysisView';
import { installEmptyApi, testDataset } from '../../test/dataset-view-fixture';

vi.mock('../../datasets/DatasetContext', () => ({ useDataset: () => ({ dataset: testDataset }) }));

describe('RiskAnalysisView API integration', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows only persisted risk and ML data available for the selected dataset', async () => {
    const { calls } = installEmptyApi();
    const onNavigateHome = vi.fn();
    render(<RiskAnalysisView onNavigateHome={onNavigateHome} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Risk Analysis' })).toBeInTheDocument();
    expect(await screen.findByText('No stored account assessments. Run dataset analysis to produce risk scores.')).toBeInTheDocument();
    expect(screen.getByText('Risk scores are not probabilities. Assessment timestamp: none')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/analytics/risk-distribution`))).toBe(true);
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/analytics/ml/models`))).toBe(true);
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/analytics/ml/anomalies`))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(onNavigateHome).toHaveBeenCalledOnce();
  });
});
