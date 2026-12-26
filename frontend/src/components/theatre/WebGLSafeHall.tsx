'use client';

import React, { Component, ReactNode, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export default function WebGLSafeHall({
  children,
  fallback2D,
}: {
  children: ReactNode;
  fallback2D: ReactNode;
}) {
  const [supported, setSupported] = useState<boolean>(true);

  useEffect(() => {
    setSupported(isWebGLAvailable());
  }, []);

  const fallbackView = (
    <div className="space-y-3">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-800">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          3D WebGL view is unavailable on this browser/device. Showing the 2D seat map instead.
        </span>
      </div>
      {fallback2D}
    </div>
  );

  if (!supported) {
    return fallbackView;
  }

  return <CanvasErrorBoundary fallback={fallbackView}>{children}</CanvasErrorBoundary>;
}
