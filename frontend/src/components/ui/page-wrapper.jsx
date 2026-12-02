import React from 'react';
import { cn } from '@/lib/utils';

export function PageWrapper({ children, className, ...props }) {
  return (
    <div 
      className={cn("max-w-6xl w-full mx-auto space-y-6 text-foreground", className)}
      {...props}
    >
      {children}
    </div>
  );
}
