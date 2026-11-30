'use client';

import { Component, type ReactNode } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, LifeBuoy } from 'lucide-react';
import { logClientError } from '@/lib/clientErrorLogger';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error): void {
    logClientError(error.message, { stack: error.stack });
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="flex min-h-[400px] flex-col items-center justify-center px-6 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-red-500/[0.08] text-red-400 mb-5">
            <AlertTriangle size={24} />
          </div>
          <h3 className="text-[16px] font-semibold text-white mb-2">Something went wrong</h3>
          <p className="text-[13px] text-[var(--text-tertiary)] max-w-md mb-6">
            {this.state.error?.message || 'An unexpected error occurred. Please try again.'}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="btn btn-primary btn-sm gap-2"
            >
              <RefreshCw size={14} />
              Reload page
            </button>
            <Link
              href="/support"
              className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3.5 py-2 text-[12.5px] font-medium text-[var(--text-secondary)] no-underline transition-colors hover:border-white/20 hover:text-white"
            >
              <LifeBuoy size={14} />
              Yordam olish
            </Link>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
