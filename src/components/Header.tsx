import { Lock, ArrowLeft } from 'lucide-react';

export type AppView = 'public' | 'admin';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  isAdminSignedIn: boolean;
}

export function Header({ activeView, onNavigate, isAdminSignedIn }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#E5D9DF]">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('public', 'consulta')}
          className="font-display text-lg font-bold tracking-tight text-[#361128] hover:text-[#7A1B3C] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C] rounded-md"
        >
          Frente Estudiantil
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {activeView === 'public' ? (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              aria-label={isAdminSignedIn ? 'Ir al Panel de Secretaría General' : 'Acceso Secretaría General'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-normal transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]/40 ${
                isAdminSignedIn
                  ? 'text-[#614E59] hover:text-[#361128]'
                  : 'text-[#B8A7B0] hover:text-[#614E59] opacity-55 hover:opacity-100 focus-visible:opacity-100'
              }`}
            >
              <Lock className="w-3 h-3" />
              {isAdminSignedIn ? 'Panel Secretaría' : 'Secretaría'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('public', 'consulta')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-[#361128] text-xs sm:text-sm font-medium hover:bg-[#F3ECF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver a consulta
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
