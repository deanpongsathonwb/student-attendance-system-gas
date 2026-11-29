import { X } from 'lucide-react';
import { useUiStore } from '@/stores/ui.store';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';
import type { ToastMessage } from '@/types/common.types';

const toastClasses: Record<ToastMessage['type'], string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  info: 'border-blue-200 bg-blue-50 text-blue-900',
};

const toastIconMap: Record<ToastMessage['type'], AppIconName> = {
  success: 'success',
  error: 'errorCircle',
  info: 'info',
};

export function ToastContainer() {
  const { toasts, removeToast } = useUiStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-6 bottom-6 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex min-w-72 max-w-md items-center gap-3 rounded-xl border px-4 py-3 shadow-lg ${toastClasses[toast.type]}`}
        >
          <AppIcon
            name={toastIconMap[toast.type]}
            className="h-5 w-5 shrink-0"
          />
          <span className="flex-1 text-sm font-medium">{toast.message}</span>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            className="rounded p-1 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
