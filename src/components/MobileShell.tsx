import type { ReactNode } from 'react';

interface MobileShellProps {
  children: ReactNode;
}

export function MobileShell({ children }: MobileShellProps) {
  return (
    <div className="h-dvh w-full overflow-hidden bg-slate-100 flex justify-center">
      <div className="relative max-w-md mx-auto w-full h-dvh overflow-hidden bg-slate-50 shadow-sm border-x border-slate-200/60 flex flex-col">
        {children}
      </div>
    </div>
  );
}
