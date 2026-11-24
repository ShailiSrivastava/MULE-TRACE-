import React from 'react';

interface State { failed: boolean }

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State { return { failed: true }; }

  render() {
    if (this.state.failed) {
      return <main className="min-h-screen bg-[#F4F0FF] p-8"><section role="alert" className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm"><h1 className="text-lg font-extrabold text-[#1E1B4B]">MuleTrace could not display this screen</h1><p className="mt-2 text-sm text-slate-600">Reload the page. If the problem continues, contact your administrator.</p><button className="mt-4 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white" onClick={() => this.setState({ failed: false })}>Try again</button></section></main>;
    }
    return this.props.children;
  }
}
