import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useResource } from './use-resource';

function ResourceProbe({ selection, load }: { selection: string; load: (selection: string) => Promise<string> }) {
  const resource = useResource(() => load(selection), [selection]);
  return <div>{resource.loading ? `Loading ${selection}` : resource.data ?? 'No data'}</div>;
}

describe('useResource request scoping', () => {
  it('hides stale results when selection changes and ignores a late response', async () => {
    const pending = new Map<string, (value: string) => void>();
    const load = (selection: string) => new Promise<string>((resolve) => pending.set(selection, resolve));
    const view = render(<ResourceProbe selection="dataset A" load={load} />);

    await act(async () => { pending.get('dataset A')?.('Dataset A response'); });
    expect(screen.getByText('Dataset A response')).toBeInTheDocument();

    view.rerender(<ResourceProbe selection="dataset B" load={load} />);
    expect(screen.getByText('Loading dataset B')).toBeInTheDocument();
    expect(screen.queryByText('Dataset A response')).not.toBeInTheDocument();

    await act(async () => { pending.get('dataset B')?.('Dataset B response'); });
    await act(async () => { pending.get('dataset A')?.('Late dataset A response'); });
    expect(screen.getByText('Dataset B response')).toBeInTheDocument();
  });
});
