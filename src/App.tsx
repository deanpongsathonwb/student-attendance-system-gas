import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { appRouter } from '@/routes';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { ToastContainer } from '@/components/feedback/Toast';

const queryClient = new QueryClient();
const SYNC_POLL_INTERVAL_MS = 5000;

export function App() {
  const syncFromServer = useAppStore((s) => s.syncFromServer);
  const checkAndSyncFromServer = useAppStore((s) => s.checkAndSyncFromServer);
  const initResetContextFromUrl = useAuthStore(
    (s) => s.initResetContextFromUrl
  );

  useEffect(() => {
    void initResetContextFromUrl();
    void syncFromServer();

    const handleTriggerSync = () => {
      if (document.visibilityState === 'visible') {
        void checkAndSyncFromServer();
      }
    };

    window.addEventListener('focus', handleTriggerSync);
    document.addEventListener('visibilitychange', handleTriggerSync);
    const intervalId = window.setInterval(
      handleTriggerSync,
      SYNC_POLL_INTERVAL_MS
    );

    return () => {
      window.removeEventListener('focus', handleTriggerSync);
      document.removeEventListener('visibilitychange', handleTriggerSync);
      window.clearInterval(intervalId);
    };
  }, [syncFromServer, checkAndSyncFromServer]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={appRouter} />
        <ToastContainer />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
