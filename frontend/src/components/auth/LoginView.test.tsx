import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LoginView } from './LoginView';

describe('LoginView', () => {
  it('shows the sign-in form without demo credentials or persistent-session controls', () => {
    render(<LoginView onAuthenticated={vi.fn(async () => undefined)} />);
    expect(screen.getByRole('heading', { name: 'Analyst Sign In' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Analyst Email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.queryByText(/Remember session|forgot password/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Demo Session|Preview Investigator/i })).not.toBeInTheDocument();
  });

  it('validates credentials before sending them to the API', async () => {
    const authenticate = vi.fn(async () => undefined);
    render(<LoginView onAuthenticated={authenticate} />);
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(await screen.findByText('Analyst email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authenticate).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Analyst Email/i), { target: { value: 'invalid-email' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(await screen.findByText('Please enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('passes valid credentials to authentication and displays API errors', async () => {
    const authenticate = vi.fn(async () => { throw new Error('Email or password is incorrect.'); });
    render(<LoginView onAuthenticated={authenticate} />);
    fireEvent.change(screen.getByLabelText(/Analyst Email/i), { target: { value: 'analyst@example.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'CorrectPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    await waitFor(() => expect(authenticate).toHaveBeenCalledWith({ email: 'analyst@example.test', password: 'CorrectPass123!' }));
    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument();
  });
});
