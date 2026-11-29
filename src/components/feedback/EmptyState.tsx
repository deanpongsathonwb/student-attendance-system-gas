import { Inbox } from 'lucide-react';
import { UI } from '@/constants';

interface EmptyStateProps {
  title?: string;
  description?: string;
}

export function EmptyState({
  title = UI.common.states.emptyTitle,
  description = UI.common.states.emptyDescription,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-12 text-center">
      <Inbox className="mb-3 h-10 w-10 text-slate-400" />
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}
