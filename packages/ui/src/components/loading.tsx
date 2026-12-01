import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../lib/utils.js';

export interface LoadingProps {
  /** Optional accessible/visible status message displayed below the spinner. */
  label?: string;
  /** When true (default), centers the loading circle over the entire viewport. */
  fullScreen?: boolean;
  /** Visual size of the spinning circle. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LoadingProps['size']>, string> = {
  sm: 'h-5 w-5',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

/**
 * Shared loading circle component for RidersClub.
 * Defaults to a viewport-centered overlay so loading state is always visible
 * in front of the app background.
 */
export function Loading({
  label = 'Loading...',
  fullScreen = true,
  size = 'lg',
  className,
}: LoadingProps): React.JSX.Element {
  const spinner = (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white/95 px-6 py-5 shadow-lg backdrop-blur-sm',
        !fullScreen && 'border-transparent bg-transparent px-0 py-8 shadow-none backdrop-blur-none',
        className,
      )}
    >
      <Loader2
        className={cn('animate-spin text-primary-600', SIZE_CLASSES[size])}
        aria-hidden="true"
      />
      {label ? (
        <p className="text-sm font-medium text-slate-700">{label}</p>
      ) : (
        <span className="sr-only">Loading...</span>
      )}
    </div>
  );

  if (!fullScreen) {
    return (
      <div role="status" aria-live="polite" className="flex w-full items-center justify-center">
        {spinner}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/15 backdrop-blur-[1px]"
    >
      {spinner}
    </div>
  );
}
