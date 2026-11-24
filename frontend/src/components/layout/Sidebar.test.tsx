import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from './Sidebar';

describe('Sidebar keyboard navigation', () => {
  it('marks the active page and closes the mobile menu with Escape', () => {
    const onClose = vi.fn();
    render(<Sidebar activeTab="graph" onTabChange={vi.fn()} isOpen onClose={onClose} />);
    expect(screen.getByRole('button', { name: 'Network Graph' })).toHaveAttribute('aria-current', 'page');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
