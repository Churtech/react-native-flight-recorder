import React, { Component, ErrorInfo, ReactNode } from 'react';
import { FlightRecorder } from '../core/flight-recorder';

export interface FlightRecorderErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  tag?: string;
  recorder?: FlightRecorder;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface FlightRecorderErrorBoundaryState {
  error: Error | null;
}

/**
 * React ErrorBoundary that automatically records uncaught render errors
 * and component stacks into FlightRecorder.
 */
export class FlightRecorderErrorBoundary extends Component<
  FlightRecorderErrorBoundaryProps,
  FlightRecorderErrorBoundaryState
> {
  override state: FlightRecorderErrorBoundaryState = {
    error: null,
  };

  static getDerivedStateFromError(
    error: Error,
  ): FlightRecorderErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const recorder = this.props.recorder ?? FlightRecorder.instance;
    recorder.error(error.message || 'React render error', {
      tag: this.props.tag ?? 'REACT_ERROR',
      error,
      stackTrace: error.stack,
      metadata: errorInfo.componentStack
        ? { componentStack: errorInfo.componentStack }
        : undefined,
    });
    this.props.onError?.(error, errorInfo);
  }

  private readonly reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error) {
      const { fallback } = this.props;
      if (typeof fallback === 'function') {
        return fallback(error, this.reset);
      }
      return fallback ?? null;
    }
    return this.props.children;
  }
}
