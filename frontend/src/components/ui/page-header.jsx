import React from 'react';
import { cn } from '@/lib/utils';

export function PageHeader({ title, description, children, className, ...props }) {
  return (
    <div className={cn("flex flex-col md:flex-row md:items-start justify-between gap-4", className)} {...props}>
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">{title}</h1>
        {description && (
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">{description}</p>
        )}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">
          {children}
        </div>
      )}
    </div>
  );
}
