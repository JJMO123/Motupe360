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
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f8] px-6 text-center">
          <div className="max-w-md rounded-2xl border border-[#e5e7ec] bg-white p-6 shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
            <h1 className="font-display text-lg font-bold text-[#111318]">
              Algo salió mal en Motupe360
            </h1>
            <p className="mt-2 text-sm text-[#4a505c]">
              Ocurrió un problema temporal al conectar con los servicios. Por favor, recarga la página.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] rounded-xl bg-[#ef8606] px-6 text-sm font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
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
