import { Outlet } from 'react-router';
import { useAppStore } from '@/stores/app.store';
import { PageSkeleton } from '@/components/feedback/Skeleton';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const isHydrated = useAppStore((s) => s.isHydrated);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-8">
          <div className="mx-auto max-w-6xl">
            {isHydrated ? <Outlet /> : <PageSkeleton />}
          </div>
        </main>
      </div>
    </div>
  );
}
