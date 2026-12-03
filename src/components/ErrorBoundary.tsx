import React from 'react';

type ErrorBoundaryState = {
  hasError: boolean;
  message: string;
};

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ha ocurrido un error inesperado.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-6 text-center">
          <div className="max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <h1 className="font-display text-lg font-bold text-[#1C1917]">
              Algo salió mal en Perú en 360°
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Ocurrió un problema temporal al conectar con los servicios. Por favor, recarga la página.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] rounded-xl bg-[#EA580C] px-6 text-sm font-bold text-white transition-colors hover:bg-[#C2410C] cursor-pointer"
            >
              Recargar app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
