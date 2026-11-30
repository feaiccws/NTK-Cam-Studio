import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { isFirestoreQuotaError, parseFirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
  isPermissionError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isQuotaError: false,
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const rawMsg = error?.message || 'An unexpected studio error occurred.';
    const fsInfo = parseFirestoreErrorInfo(rawMsg);
    const effectiveMsg = fsInfo ? fsInfo.error : rawMsg;
    const isQuotaError = isFirestoreQuotaError(effectiveMsg);
    const isPermissionError = effectiveMsg.toLowerCase().includes('permission');

    return {
      hasError: true,
      errorMessage: effectiveMsg,
      isQuotaError,
      isPermissionError,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Studio ErrorBoundary caught an error:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const heading = this.state.isQuotaError
      ? 'Cloud Sync Daily Quota Reached'
      : this.state.isPermissionError
        ? 'Cloud Sync Access Restricted'
        : 'NTK Cam Studio hit an unexpected issue';

    const guidance = this.state.isQuotaError
      ? 'Your Firebase Firestore daily read/write limit has been reached. You can continue working locally after reloading, or retry later when quota resets.'
      : this.state.isPermissionError
        ? 'Your session could not access the cloud workspace. Please reload and sign in again with your Google account.'
        : 'Reloading the studio will restore your workspace safely.';

    return (
      <div className="min-h-[100dvh] w-full flex items-center justify-center p-6 bg-[#F3F5F9] dark:bg-[#0B0C0F] text-slate-900 dark:text-[#F4F5F7]">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#242834] bg-white dark:bg-[#12141B] p-6 shadow-xl space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="space-y-1 min-w-0">
              <h1 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {heading}
              </h1>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {guidance}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-[#0D0F14] border border-slate-200 dark:border-[#1F232D] px-3 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-400 break-words max-h-28 overflow-y-auto">
            {this.state.errorMessage}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={this.handleReload}
              className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reload Studio</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
