import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="wll-surface rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="h-12 w-12 rounded-xl wll-subtle flex items-center justify-center text-slate-500 dark:text-slate-400">
        {icon}
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading workspace data">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="wll-surface rounded-xl p-5 space-y-3">
            <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-7 w-16 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="wll-surface rounded-2xl p-6 space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 w-full rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        ))}
      </div>
    </div>
  );
}
