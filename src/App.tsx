import { useEffect, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, type User } from 'firebase/auth';
import { auth, testConnection } from './firebase';
import { checkIsAuthorizedAdmin } from './services/padronService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type AppView } from './components/Header';
import { PublicPortal } from './components/PublicPortal';
import { SecretariaPanel } from './components/SecretariaPanel';
import { FaqSection } from './components/FaqSection';
import { FE_EMAIL } from './utils/text';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() => {
    try {
      if (window.sessionStorage.getItem('fe_pending_admin_redirect') === '1') {
        return 'admin';
      }
    } catch {
      // ignore storage errors
    }
    return 'public';
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [redirectAuthError, setRedirectAuthError] = useState('');

  useEffect(() => {
    void testConnection();

    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          setActiveView('admin');
        }
      })
      .catch((err: unknown) => {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/unauthorized-domain') {
          setRedirectAuthError(
            `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
          );
        } else if (code) {
          setRedirectAuthError(
            `No pudimos completar el ingreso con Google (${code}).`
          );
        }
      })
      .finally(() => {
        try {
          window.sessionStorage.removeItem('fe_pending_admin_redirect');
        } catch {
          // ignore
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setCheckingAdmin(true);
        const allowed = await checkIsAuthorizedAdmin(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified
        );
        setIsAuthorizedAdmin(allowed);
        setCheckingAdmin(false);
      } else {
        setIsAuthorizedAdmin(false);
        setCheckingAdmin(false);
      }
    });
    return unsubscribe;
  }, []);

  const handleNavigate = (view: AppView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'public' && sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <ErrorBoundary>
      <div className="relative min-h-screen flex flex-col bg-fe-canvas text-[#1F102E] overflow-x-clip">
        {/* Soft ambient diffused red & purple washes */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden -z-10"
        >
          <div className="absolute -top-28 -left-24 w-[28rem] h-[28rem] rounded-full bg-[#E11D48]/14 blur-3xl" />
          <div className="absolute top-12 -right-28 w-[32rem] h-[32rem] rounded-full bg-[#7C3AED]/16 blur-3xl" />
          <div className="absolute bottom-24 left-1/3 w-[26rem] h-[26rem] rounded-full bg-[#A21CAF]/10 blur-3xl" />
        </div>

        <Header
          activeView={activeView}
          onNavigate={handleNavigate}
          isAdminSignedIn={Boolean(user && isAuthorizedAdmin)}
        />

        <div className="flex-1">
          {activeView === 'public' ? (
            <PublicPortal />
          ) : (
            <SecretariaPanel
              user={user}
              authReady={authReady}
              isAuthorizedAdmin={isAuthorizedAdmin}
              checkingAdmin={checkingAdmin}
              initialAuthError={redirectAuthError}
            />
          )}
        </div>

        <FaqSection />

        <footer className="relative bg-white/80 backdrop-blur-md border-t border-[#E5D7EE]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5E4B6E]">
            <p className="font-medium text-[#311450]">Padrón Nacional · Frente Estudiantil</p>
            <a
              href={`mailto:${FE_EMAIL}`}
              className="font-mono hover:text-[#B91C4A] transition-colors"
            >
              {FE_EMAIL}
            </a>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
