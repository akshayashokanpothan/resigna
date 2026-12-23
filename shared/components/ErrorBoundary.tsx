'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logger } from '@/shared/logger';
import { ErrorPage } from './ErrorPage';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  /**
   * When this value changes (for example the pathname), a boundary that has caught an error
   * clears it and renders its children again. Without it, one failed page leaves the whole
   * area on the error screen after the person clicks to another page, until a full refresh.
   */
  resetKey?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error boundary for catching render-phase errors.
 * Wrap any subtree that should degrade gracefully.
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.hasError && prev.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('ErrorBoundary caught an error', error, {
      componentStack: info.componentStack ?? undefined,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <ErrorPage
            title="Something went wrong"
            description="An unexpected error occurred. Please try refreshing the page."
            error={this.state.error}
            showRetry
            onRetry={() => this.setState({ hasError: false, error: null })}
          />
        )
      );
    }
    return this.props.children;
  }
}
