import type { ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

type AlertVariant = 'info' | 'success' | 'error';

interface AlertProps {
  variant?: AlertVariant;
  children: ReactNode;
  className?: string;
}

const alertClasses: Record<AlertVariant, string> = {
  info: 'bg-blue-50 border-blue-200 text-blue-800',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  error: 'bg-rose-50 border-rose-200 text-rose-800',
};

const alertIconMap: Record<AlertVariant, AppIconName> = {
  info: 'info',
  success: 'success',
  error: 'error',
};

export function Alert({
  variant = 'info',
  children,
  className = '',
}: AlertProps) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${alertClasses[variant]} ${className}`}
    >
      <AppIcon name={alertIconMap[variant]} className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
