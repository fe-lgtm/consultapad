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
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#4C1736] text-white text-xs sm:text-sm font-medium hover:bg-[#361128] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C] focus-visible:ring-offset-2"
            >
              <Lock className="w-3.5 h-3.5" />
              {isAdminSignedIn ? 'Panel Secretaría' : 'Ingresa acá'}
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
