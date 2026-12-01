import * as React from 'react';
import { cn } from '../lib/utils.js';
import { Loading } from './loading.js';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-slate-200/80', className)}
      aria-hidden="true"
      {...props}
    />
  );
}

export interface RemoteLoadingStateProps {
  remoteName: string;
}

export function RemoteLoadingState({ remoteName }: RemoteLoadingStateProps): React.JSX.Element {
  return <Loading fullScreen label={`Loading ${remoteName}...`} />;
}

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  fullHeight?: boolean;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  fullHeight = false,
}: EmptyStateProps): React.JSX.Element {
  return (
    <div
      className={
        fullHeight
          ? 'flex min-h-[60vh] flex-1 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm'
          : 'flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center'
      }
    >
      {icon && (
        <div
          className={
            fullHeight
              ? 'flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500'
              : 'mb-3 text-primary-600'
          }
        >
          {icon}
        </div>
      )}
      <h3 className={fullHeight ? 'mt-3 text-base font-semibold text-slate-900' : 'text-base font-semibold text-slate-900'}>
        {title}
      </h3>
      <p className={fullHeight ? 'mt-1 max-w-md text-xs leading-relaxed text-slate-500' : 'mt-1 max-w-md text-sm text-slate-600'}>
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

