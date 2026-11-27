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
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf9f8] px-6 text-center">
          <div className="max-w-md rounded-2xl bg-white p-6 shadow-md">
            <h1 className="text-lg font-bold text-[#231a0f]">
              Algo salió mal en Motupe360
            </h1>
            <p className="mt-2 text-sm text-[#555555]">
              Ocurrió un problema temporal al conectar con los servicios. Por favor, recarga la página.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-full bg-[#ef8606] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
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
