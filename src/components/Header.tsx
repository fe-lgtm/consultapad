import { Lock, ArrowLeft } from 'lucide-react';

export type AppView = 'public' | 'admin';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  isAdminSignedIn: boolean;
}

export function Header({ activeView, onNavigate, isAdminSignedIn }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-16 bg-white/80 backdrop-blur-xl border-b border-[#E5D7EE]/90">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#E11D48]/55 via-[#9333EA]/50 to-[#4C1D95]/55 pointer-events-none"
      />
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('public', 'consulta')}
          className="font-display text-lg font-bold tracking-tight fe-gradient-text hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] rounded-md"
        >
          Frente Estudiantil
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {activeView === 'public' ? (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              aria-label={isAdminSignedIn ? 'Ir al Panel de Secretaría General' : 'Acceso Secretaría General'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-normal transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]/40 ${
                isAdminSignedIn
                  ? 'text-[#5E4B6E] hover:text-[#311450]'
                  : 'text-[#B9A7C9] hover:text-[#5E4B6E] opacity-50 hover:opacity-100 focus-visible:opacity-100'
              }`}
            >
              <Lock className="w-3 h-3" />
              {isAdminSignedIn ? 'Panel Secretaría' : 'Secretaría'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('public', 'consulta')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#E5D7EE] bg-white/85 text-[#311450] text-xs sm:text-sm font-medium hover:bg-[#F1E8F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
