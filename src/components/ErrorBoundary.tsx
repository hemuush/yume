import { Component, ErrorInfo, ReactNode } from 'react';
import { AppErrorScreen } from './AppErrorScreen';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// Without this an uncaught error crashes the whole app (release Hermes builds show no red box, they just
// close); wrapping the app once turns a bug in one screen into a recoverable message.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  // Logged to logcat only: on-device by design, no crash-reporting service. Keeps the error and
  // component stack available after the fallback renders.
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      return (
        <AppErrorScreen
          title="Something went wrong"
          detail={this.state.error.message}
          entriesSafe
          onRetry={this.reset}
        />
      );
    }
    return this.props.children;
  }
}
