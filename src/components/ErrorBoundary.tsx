import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#070B14] px-6 text-center text-slate-100">
        <div className="max-w-md rounded-2xl border border-amber-400/35 bg-[#0c1426] p-8 shadow-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-400">
            Prabh Sandhu Creation
          </div>
          <h1 className="mt-3 font-['Barlow_Condensed'] text-4xl font-bold tracking-wide text-white">
            Something Interrupted the Match
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Your browser hit a temporary rendering hiccup. Tap below to jump right back into the game.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-[#0b101b] transition-colors hover:bg-amber-400"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Reload Game</span>
          </button>
        </div>
      </div>
    );
  }
}
