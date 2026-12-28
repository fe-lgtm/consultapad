import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Ocurrió un error inesperado al comunicarse con la base de datos.';
    if (error.message.includes('permission') || error.message.includes('insufficient')) {
      readable = 'No tienes permisos suficientes para realizar esta acción.';
    } else if (error.message.includes('Quota exceeded')) {
      readable = 'Se alcanzó el límite diario temporal del servicio. Intenta nuevamente mañana.';
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5D9DF] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#F3ECF0] text-[#7A1B3C] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-semibold text-[#1D0E18] mb-2">
              Algo no salió como esperábamos
            </h1>
            <p className="text-sm text-[#614E59] leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4C1736] text-white text-sm font-medium hover:bg-[#361128] transition-colors min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
