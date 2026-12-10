import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { clearAllAdminStorage } from '../utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Admin ErrorBoundary] Uncaught error:', error, info.componentStack);
  }

  handleResetAndReload = () => {
    clearAllAdminStorage();
    try {
      sessionStorage.removeItem('sssa_chunk_reload');
    } catch {
      // Ignore storage access errors
    }
    window.location.replace('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#1E140E] flex items-center justify-center p-4 font-sans">
          <div className="max-w-md w-full bg-[#271911] border border-[#A77B42]/40 rounded-2xl p-8 shadow-2xl text-[#EAE0D2] text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-red-950/60 border border-red-800/40 text-red-300 mx-auto flex items-center justify-center">
              <ShieldAlert className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h1 className="font-serif text-xl font-bold text-white tracking-wide">
                Session Interrupted
              </h1>
              <p className="text-xs text-[#EAE0D2]/80 leading-relaxed">
                The Admin Portal encountered an unexpected display error. Resetting your local session cache will safely restore access without affecting database records.
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-red-200/80 bg-[#1E140E] border border-red-900/40 rounded-lg px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#A77B42] text-white text-xs uppercase tracking-widest font-bold hover:bg-[#8f6633] transition-colors shadow-lg cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reset Session &amp; Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
