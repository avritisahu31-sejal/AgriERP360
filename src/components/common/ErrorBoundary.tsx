import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('AgriERP 360 ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let parsedError: { error?: string; operationType?: string; path?: string } | null = null;
      try {
        parsedError = JSON.parse(this.state.message);
      } catch {
        parsedError = null;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F6F7] dark:bg-[#0B121B] p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-lg p-6">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold">Application Security or Data Exception</h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
              {parsedError
                ? `Firestore ${parsedError.operationType} failed at "${parsedError.path}": ${parsedError.error}`
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Recover Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
