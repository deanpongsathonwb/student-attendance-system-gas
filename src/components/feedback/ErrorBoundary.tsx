import { Component, type ErrorInfo, type ReactNode } from 'react';
import { UI } from '@/constants';
import { Button } from '@/components/ui/Button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // บันทึกข้อผิดพลาดที่ถูกดักจับโดย ErrorBoundary
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
          <h2 className="text-lg font-semibold text-slate-900">
            {UI.common.states.errorTitle}
          </h2>
          <p className="text-sm text-slate-600">
            {UI.common.states.errorDescription}
          </p>
          <Button onClick={() => window.location.reload()}>
            {UI.common.states.retry}
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
