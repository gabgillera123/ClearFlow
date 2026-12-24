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
    let friendly = 'Something unexpected happened while loading your financial workspace.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.operationType) {
        friendly = `We could not complete a cloud ${parsed.operationType} request. Please sign in again or reload to continue.`;
      }
    } catch {
      if (error.message && error.message.length < 160) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F9FC] flex items-center justify-center p-6">
          <div
            role="alert"
            className="max-w-md w-full bg-white border border-[#DDE8F0] rounded-2xl p-6 text-center"
          >
            <div className="w-12 h-12 rounded-xl bg-[#FEF2F2] text-[#BE123C] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[#0B253A] mb-2">Workspace interrupted</h1>
            <p className="text-sm text-[#3B556B] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload ClearFlow
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
