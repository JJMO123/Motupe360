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
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F6F2] px-6 text-center dark:bg-[#161517]">
          <div className="max-w-md rounded-2xl border border-[#E2DFE7] bg-white p-6 shadow-[0_12px_32px_rgba(22,21,23,0.12)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
            <h1 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
              Algo salió mal en Perú en 360°
            </h1>
            <p className="mt-2 text-sm text-[#4A4752] dark:text-[#C6C2CE]">
              Ocurrió un problema temporal al conectar con los servicios. Por favor, recarga la página.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-6 text-sm font-bold text-white transition-all hover:brightness-110 cursor-pointer"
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
