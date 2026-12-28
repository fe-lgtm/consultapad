import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileEdit,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import { auth, googleProvider, PRIMARY_ADMIN_EMAIL } from '../firebase';
import {
  CORRECTION_STATUS_LABELS,
  getPadronFieldLabel,
  PADRON_FIELDS,
  VOTE_CHANGE_STATUS_LABELS,
  type CorrectionRequest,
  type CorrectionStatus,
  type FieldChangeDiff,
  type ImportBatch,
  type PadronMember,
  type PoliticalVoteRecord,
  type VoteChangeRequest,
  type VoteChangeStatus,
} from '../types/padron';
import {
  fetchAllPadronMembers,
  fetchAllPoliticalVotes,
  fetchCorrectionRequests,
  fetchImportBatches,
  fetchVoteChangeRequests,
  normalizeExistingPoliticalVotes,
  reviewCorrectionRequestBatch,
  reviewVoteChangeRequest,
  seedDemoDataset,
} from '../services/padronService';
import { downloadPadronTemplate, exportVoteChangeRequests } from '../utils/excel';
import { isValidRut } from '../utils/rut';
import { formatBirthDateCL, formatDateCL } from '../utils/text';
import { AdminImportPanel } from './AdminImportPanel';

type AdminTab = 'resumen' | 'correcciones' | 'votos' | 'importar' | 'padron' | 'panel_vp';

interface SecretariaPanelProps {
  user: User | null;
  authReady: boolean;
  isAuthorizedAdmin: boolean;
  checkingAdmin: boolean;
  initialAuthError?: string;
}

export function SecretariaPanel({
  user,
  authReady,
  isAuthorizedAdmin,
  checkingAdmin,
  initialAuthError = '',
}: SecretariaPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('resumen');
  const [authError, setAuthError] = useState(initialAuthError);
  const [signingIn, setSigningIn] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  useEffect(() => {
    if (initialAuthError) {
      setAuthError(initialAuthError);
    }
  }, [initialAuthError]);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const [members, setMembers] = useState<PadronMember[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [voteChanges, setVoteChanges] = useState<VoteChangeRequest[]>([]);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [vpRecords, setVpRecords] = useState<PoliticalVoteRecord[]>([]);

  // Filters
  const [corrFilter, setCorrFilter] = useState<'todas' | CorrectionStatus>('pendiente');
  const [corrSearch, setCorrSearch] = useState('');
  const [voteFilter, setVoteFilter] = useState<'todos' | VoteChangeStatus>('todos');
  const [voteSearch, setVoteSearch] = useState('');
  const [padronSearch, setPadronSearch] = useState('');
  const [padronRegionFilter, setPadronRegionFilter] = useState('');
  const [onlyUnverifiedRut, setOnlyUnverifiedRut] = useState(false);
  const [visibleMemberLimit, setVisibleMemberLimit] = useState(100);
  const [vpSearch, setVpSearch] = useState('');
  const [vpStatusFilter, setVpStatusFilter] = useState<'todos' | 'en_fe' | 'otros'>('todos');
  const [visibleVpLimit, setVisibleVpLimit] = useState(100);
  const [vpNormalizeOrder, setVpNormalizeOrder] = useState<
    'apellidos_nombres' | 'nombres_apellidos'
  >('apellidos_nombres');
  const [normalizingVp, setNormalizingVp] = useState(false);
  const [expandedMemberRut, setExpandedMemberRut] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const existingRutKeys = useMemo(
    () => new Set(members.map((m) => m.rutKey)),
    [members]
  );

  const loadAllAdminData = useCallback(async () => {
    if (!isAuthorizedAdmin) return;
    setLoadingData(true);
    setDataError('');
    try {
      const [m, c, v, b, vp] = await Promise.all([
        fetchAllPadronMembers(),
        fetchCorrectionRequests(),
        fetchVoteChangeRequests(),
        fetchImportBatches(),
        fetchAllPoliticalVotes(),
      ]);
      setMembers(m);
      setCorrections(c);
      setVoteChanges(v);
      setBatches(b);
      setVpRecords(vp);
    } catch (err) {
      console.error(err);
      setDataError('No fue posible cargar todos los datos de Secretaría General.');
    } finally {
      setLoadingData(false);
    }
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    if (authReady && isAuthorizedAdmin) {
      void loadAllAdminData();
    }
  }, [authReady, isAuthorizedAdmin, loadAllAdminData]);

  const resolveLoginEmail = (raw: string): string => {
    const cleaned = raw.trim().toLowerCase().replace(/\.+$/, '');
    if (!cleaned) return '';
    if (cleaned.includes('@')) return cleaned;
    return `${cleaned}@frenteampliochile.cl`;
  };

  const handleCredentialsSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const email = resolveLoginEmail(usernameInput);
    if (!email || !passwordInput) {
      setAuthError('Ingresa tu usuario y contraseña.');
      return;
    }
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, email, passwordInput);
      setPasswordInput('');
    } catch (err) {
      console.error(err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        setAuthError(
          `Usuario o contraseña incorrectos para ${email}. Verifica que la cuenta exista en Firebase Authentication.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'El inicio de sesión con usuario/contraseña aún no está activado. Activa «Correo electrónico/Contraseña» en Firebase Console → Authentication → Sign-in method.'
        );
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Demasiados intentos seguidos. Espera unos minutos e intenta nuevamente.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Error de red al conectar con el servicio de autenticación.');
      } else {
        setAuthError(`No pudimos iniciar sesión (${code || 'error desconocido'}).`);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      try {
        window.sessionStorage.setItem('fe_pending_admin_redirect', '1');
      } catch {
        // ignore storage errors
      }
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setAuthError(
          `No pudimos iniciar sesión con Google (${code || 'error desconocido'}).`
        );
      }
      setSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await handleGoogleRedirectSignIn();
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Cerraste la ventana de Google antes de completar el ingreso.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Error de red al conectar con Google. Revisa tu conexión e intenta nuevamente.');
      } else {
        setAuthError(
          `No pudimos abrir la ventana emergente de Google (${code || 'bloqueada'}). Usa el botón "Ingresar en esta misma pestaña".`
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSeedDemo = async () => {
    if (!user?.email) return;
    setSeeding(true);
    setActionMsg('');
    setDataError('');
    try {
      const res = await seedDemoDataset(new Set(existingRutKeys), user.email);
      setActionMsg(
        `Datos de prueba cargados: ${res.nuevos} registros nuevos y ${res.actualizados} actualizados (con nómina de voto político).`
      );
      await loadAllAdminData();
    } catch (err) {
      console.error(err);
      setDataError('No pudimos cargar los datos de demostración.');
    } finally {
      setSeeding(false);
    }
  };

  const handleReviewCorrectionGroup = async (
    group: {
      groupKey: string;
      rutFormateado: string;
      requests: CorrectionRequest[];
      mergedChanges: Record<string, FieldChangeDiff>;
      latestNote: string;
    },
    newStatus: CorrectionStatus,
    applyToPadron: boolean
  ) => {
    if (!user?.email) return;
    setBusyId(group.groupKey);
    setActionMsg('');
    try {
      await reviewCorrectionRequestBatch({
        requests: group.requests,
        mergedChanges: group.mergedChanges,
        newStatus,
        notaAdmin: adminNotes[group.groupKey] ?? group.latestNote,
        adminEmail: user.email,
        applyToPadron,
      });
      setActionMsg(
        newStatus === 'aprobada'
          ? `Modificación de ${group.rutFormateado} aprobada y aplicada al padrón.`
          : `Modificación de ${group.rutFormateado} marcada como ${CORRECTION_STATUS_LABELS[newStatus].toLowerCase()}.`
      );
      await loadAllAdminData();
    } catch (err) {
      console.error(err);
      setDataError('Error al actualizar la solicitud de corrección.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewVoteChange = async (
    req: VoteChangeRequest,
    newStatus: VoteChangeStatus
  ) => {
    if (!user?.email) return;
    setBusyId(req.id);
    setActionMsg('');
    try {
      await reviewVoteChangeRequest({
        id: req.id,
        newStatus,
        notaAdmin: adminNotes[req.id] ?? req.notaAdmin,
        adminEmail: user.email,
      });
      setActionMsg(
        `Seguimiento de ${req.nombreCompleto} actualizado a «${VOTE_CHANGE_STATUS_LABELS[newStatus]}».`
      );
      await loadAllAdminData();
    } catch (err) {
      console.error(err);
      setDataError('Error al actualizar el estado del cambio de voto.');
    } finally {
      setBusyId(null);
    }
  };

  const groupedCorrections = useMemo(() => {
    const q = corrSearch.trim().toLowerCase();
    const filtered = corrections.filter((c) => {
      if (corrFilter !== 'todas' && c.status !== corrFilter) return false;
      if (!q) return true;
      return (
        c.rutFormateado.toLowerCase().includes(q) ||
        c.rutKey.toLowerCase().includes(q) ||
        c.nombreReferencia.toLowerCase().includes(q) ||
        c.mailContacto.toLowerCase().includes(q)
      );
    });

    const buckets = new Map<string, CorrectionRequest[]>();
    for (const req of filtered) {
      const groupKey = `${req.rutKey}::${req.status}`;
      const list = buckets.get(groupKey) ?? [];
      list.push(req);
      buckets.set(groupKey, list);
    }

    return Array.from(buckets.entries()).map(([groupKey, list]) => {
      // Ordenar de más antigua a más reciente para preservar oldValue inicial y newValue final
      const chronological = [...list].sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return ta - tb;
      });
      const mergedChanges: Record<string, FieldChangeDiff> = {};
      const commentsSet = new Set<string>();
      for (const req of chronological) {
        for (const [fieldKey, diff] of Object.entries(req.changes)) {
          if (mergedChanges[fieldKey]) {
            mergedChanges[fieldKey] = {
              label: diff.label,
              oldValue: mergedChanges[fieldKey].oldValue,
              newValue: diff.newValue,
            };
          } else {
            mergedChanges[fieldKey] = { ...diff };
          }
        }
        const trimmedComment = req.comentario?.trim();
        if (trimmedComment) commentsSet.add(trimmedComment);
      }
      const latest = chronological[chronological.length - 1];
      return {
        groupKey,
        rutKey: latest.rutKey,
        rutFormateado: latest.rutFormateado,
        nombreReferencia: latest.nombreReferencia,
        mailContacto: latest.mailContacto,
        tipo: latest.tipo,
        status: latest.status,
        createdAt: latest.createdAt,
        latestNote: latest.notaAdmin,
        requests: chronological,
        mergedChanges,
        mergedComments: Array.from(commentsSet),
      };
    });
  }, [corrections, corrFilter, corrSearch]);

  const filteredVoteChanges = useMemo(() => {
    const q = voteSearch.trim().toLowerCase();
    return voteChanges.filter((v) => {
      if (voteFilter !== 'todos' && v.status !== voteFilter) return false;
      if (!q) return true;
      return (
        v.rutFormateado.toLowerCase().includes(q) ||
        v.nombreCompleto.toLowerCase().includes(q) ||
        v.nombreNormalizado.toLowerCase().includes(q) ||
        v.casaEstudios.toLowerCase().includes(q) ||
        v.region.toLowerCase().includes(q)
      );
    });
  }, [voteChanges, voteFilter, voteSearch]);

  const regionsAvailable = useMemo(
    () => Array.from(new Set(members.map((m) => m.region).filter(Boolean))).sort(),
    [members]
  );

  const isMemberRutUnverified = (m: PadronMember) =>
    m.rutVerificado === false || !isValidRut(m.rut);

  const filteredMembers = useMemo(() => {
    const q = padronSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (padronRegionFilter && m.region !== padronRegionFilter) return false;
      if (onlyUnverifiedRut && !isMemberRutUnverified(m)) return false;
      if (!q) return true;
      return (
        m.rut.toLowerCase().includes(q) ||
        m.rutKey.toLowerCase().includes(q) ||
        m.nombre.toLowerCase().includes(q) ||
        m.nombreNormalizado.toLowerCase().includes(q) ||
        m.casaEstudios.toLowerCase().includes(q) ||
        m.mail.toLowerCase().includes(q)
      );
    });
  }, [members, padronSearch, padronRegionFilter, onlyUnverifiedRut]);

  const filteredVpRecords = useMemo(() => {
    const q = vpSearch
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    return vpRecords.filter((rec) => {
      if (vpStatusFilter === 'en_fe' && !rec.enFrenteEstudiantil) return false;
      if (vpStatusFilter === 'otros' && rec.enFrenteEstudiantil) return false;
      if (!q) return true;
      return (
        rec.nombreNormalizado.includes(q) ||
        rec.nameKey.includes(q.replace(/\s+/g, '_')) ||
        (rec.region || '').toUpperCase().includes(q) ||
        rec.frenteActual.toUpperCase().includes(q) ||
        rec.fuente.toUpperCase().includes(q)
      );
    });
  }, [vpRecords, vpSearch, vpStatusFilter]);

  const nonStrictVpCount = useMemo(
    () => vpRecords.filter((rec) => rec.nameKey.split('_').filter(Boolean).length !== 3).length,
    [vpRecords]
  );

  const handleNormalizeVpRecords = async () => {
    setNormalizingVp(true);
    setActionMsg('');
    setDataError('');
    try {
      const res = await normalizeExistingPoliticalVotes(vpRecords, vpNormalizeOrder);
      setActionMsg(
        `Nómina de voto político normalizada: ${res.actualizados} registros limpiados al formato de 3 palabras${res.eliminados > 0 ? `, ${res.eliminados} claves antiguas reemplazadas` : ''}${res.omitidos > 0 ? ` y ${res.omitidos} omitidos por tener menos de 3 palabras` : ''}.`
      );
      await loadAllAdminData();
    } catch (err) {
      console.error(err);
      setDataError('No pudimos normalizar la nómina de voto político.');
    } finally {
      setNormalizingVp(false);
    }
  };

  const votoPoliticoCount = vpRecords.length;

  const kpis = useMemo(() => {
    const rutPorVerificar = members.filter(isMemberRutUnverified).length;
    const pendientesCorr = new Set(
      corrections.filter((c) => c.status === 'pendiente').map((c) => c.rutKey)
    ).size;
    const iniciadosVoto = voteChanges.filter(
      (v) => v.status === 'iniciado' || v.status === 'en_revision'
    ).length;
    return {
      totalPadron: members.length,
      votoPoliticoCount,
      vpEnFe: vpRecords.filter((r) => r.enFrenteEstudiantil).length,
      rutPorVerificar,
      pendientesCorr,
      iniciadosVoto,
    };
  }, [members, corrections, voteChanges, vpRecords, votoPoliticoCount]);

  if (!authReady || checkingAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 py-20 text-center">
        <p className="text-sm text-[#614E59]">Verificando sesión…</p>
      </main>
    );
  }

  // Login Screen
  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-4 py-10 sm:py-16">
        <div className="card-fe-glass rounded-2xl overflow-hidden">
          <div className="relative h-40 sm:h-44 bg-gradient-to-br from-[#3B0764] via-[#9B1C6F] to-[#C81E4B]">
            <img
              src="/assets/aistudio/152c3ef7-feff-40b9-a204-08ac5fa2c8c4_5ba20dd6.jpeg"
              alt="Equipo y militantes del Frente Estudiantil"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-[50%_38%]"
            />
            <div className="absolute inset-0 bg-gradient-to-tr from-[#3B0764]/88 via-[#86198F]/42 to-[#E11D48]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1F102E]/88 via-transparent to-transparent" />
            <div className="relative h-full px-6 flex flex-col justify-end pb-4 text-white">
              <p className="text-xs font-medium text-[#FCE7F3]">Acceso restringido</p>
              <h1 className="font-display text-2xl font-bold leading-tight">
                Secretaría General
              </h1>
            </div>
          </div>
          <div className="p-6 sm:p-8 space-y-5">
            <p className="text-sm text-[#5E4B6E] leading-relaxed">
              Ingresa con la cuenta autorizada para administrar el Padrón Nacional, cargar nóminas
              Excel/CSV, revisar correcciones y exportar solicitudes de cambio de voto político.
            </p>

            {authError && (
              <p className="text-sm text-[#9F1239] bg-[#FFF1F5] border border-[#F3B8C8] rounded-xl px-4 py-3">
                {authError}
              </p>
            )}

            <form onSubmit={handleCredentialsSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-user" className="text-xs font-semibold text-[#311450] block">
                  Usuario o correo
                </label>
                <input
                  id="admin-user"
                  type="text"
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => {
                    setAuthError('');
                    setUsernameInput(e.target.value);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9C6E8] bg-[#FAF6FD] text-sm text-[#1F102E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-pass" className="text-xs font-semibold text-[#311450] block">
                  Contraseña
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => {
                    setAuthError('');
                    setPasswordInput(e.target.value);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9C6E8] bg-[#FAF6FD] text-sm text-[#1F102E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 rounded-xl btn-fe-gradient text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {signingIn ? 'Ingresando…' : 'Ingresar a Secretaría General'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs text-[#614E59]">
              <span className="h-px flex-1 bg-[#E5D9DF]" />
              <span>o con Google</span>
              <span className="h-px flex-1 bg-[#E5D9DF]" />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#E5D9DF] bg-white text-xs font-medium text-[#361128] hover:bg-[#F3ECF0] disabled:opacity-60 transition-colors cursor-pointer"
              >
                Continuar con Google
              </button>
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleRedirectSignIn()}
                className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl border border-[#E5D9DF] bg-[#FAF7F9] text-xs font-medium text-[#614E59] hover:text-[#1D0E18] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                Misma pestaña
              </button>
            </div>

            <p className="text-xs text-[#614E59] border-t border-[#F0E7EC] pt-4 leading-relaxed">
              Cuenta principal habilitada:{' '}
              <span className="font-mono font-medium text-[#361128]">{PRIMARY_ADMIN_EMAIL}</span>.
            </p>
          </div>
        </div>
      </main>
    );
  }

  // Unauthorized signed-in user
  if (!isAuthorizedAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 py-12 sm:py-20">
        <div className="bg-white border border-[#E5D9DF] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#FAF0F3] text-[#7A1B3C] flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-[#1D0E18]">
              Cuenta sin permisos de Secretaría General
            </h1>
            <p className="text-sm text-[#614E59] leading-relaxed">
              Iniciaste sesión como <span className="font-mono font-medium text-[#1D0E18]">{user.email}</span>,
              pero esta cuenta no figura autorizada para administrar el Padrón Nacional.
            </p>
            <p className="text-xs text-[#614E59] bg-[#FAF7F9] border border-[#E5D9DF] rounded-xl px-3.5 py-2.5 leading-relaxed">
              Para habilitarla en Firestore, crea el documento{' '}
              <span className="font-mono text-[#1D0E18]">admins/{user.uid}</span> con los campos{' '}
              <span className="font-mono">uid</span>, <span className="font-mono">email</span>,{' '}
              <span className="font-mono">nombre</span> y <span className="font-mono">createdAt</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border border-[#E5D9DF] bg-white text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </main>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
    {
      id: 'correcciones',
      label: 'Correcciones',
      icon: FileEdit,
      count: kpis.pendientesCorr,
    },
    {
      id: 'votos',
      label: 'Cambio de voto',
      icon: Vote,
      count: kpis.iniciadosVoto,
    },
    { id: 'importar', label: 'Cargar Excel', icon: Upload },
    { id: 'padron', label: 'Padrón', icon: Users, count: kpis.totalPadron },
    { id: 'panel_vp', label: 'Panel VP', icon: ShieldCheck, count: kpis.votoPoliticoCount },
  ];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar on Desktop / Horizontal Scroll Tabs on Mobile */}
        <aside className="lg:col-span-3 lg:sticky lg:top-24 space-y-4">
          <div className="card-fe-glass rounded-2xl p-4 space-y-4">
            <div className="pb-3 border-b border-[#EFE4F5]">
              <p className="text-xs font-semibold fe-gradient-text">Secretaría General</p>
              <p className="text-sm font-medium text-[#1F102E] truncate mt-0.5">{user.email}</p>
            </div>

            <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'btn-fe-gradient'
                        : 'text-[#5E4B6E] hover:bg-[#F3E9F9] hover:text-[#1F102E]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          active ? 'text-[#FCE7F3]' : 'text-[#9F1239]'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-[#F0E7EC] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void loadAllAdminData()}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#614E59] hover:text-[#1D0E18] min-h-[36px] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A1B3C] hover:underline min-h-[36px] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <section className="lg:col-span-9 space-y-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1D0E18]">
                {activeTab === 'resumen'
                  ? 'Panel de gestión del padrón'
                  : activeTab === 'correcciones'
                    ? 'Solicitudes de corrección'
                    : activeTab === 'votos'
                      ? 'Seguimiento de cambio de voto político'
                      : activeTab === 'importar'
                        ? 'Importación de archivos Excel / CSV'
                        : activeTab === 'panel_vp'
                          ? 'Panel VP — Padrón de Votos Políticos'
                          : 'Directorio del Padrón Nacional'}
              </h1>
            </div>
          </div>

          {actionMsg && (
            <div className="flex items-start gap-2.5 text-sm text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-4 py-3">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionMsg}</span>
            </div>
          )}

          {dataError && (
            <div className="flex items-start gap-2.5 text-sm text-[#7A1B3C] bg-[#FAF0F3] border border-[#DFB3C2] rounded-xl px-4 py-3">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{dataError}</span>
            </div>
          )}

          {/* TAB: RESUMEN */}
          {activeTab === 'resumen' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E5D9DF] rounded-2xl p-5 space-y-1">
                  <p className="text-xs font-medium text-[#614E59]">Registros en padrón</p>
                  <p className="font-mono text-3xl font-semibold text-[#1D0E18] tabular-nums">
                    {kpis.totalPadron}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('panel_vp')}
                  className="text-left bg-white border border-[#E5D9DF] hover:border-[#166534] rounded-2xl p-5 space-y-1 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-medium text-[#614E59]">Padrón de votos políticos</p>
                  <p className="font-mono text-3xl font-semibold text-[#166534] tabular-nums">
                    {kpis.votoPoliticoCount}
                  </p>
                  <p className="text-[11px] text-[#614E59] tabular-nums">
                    {kpis.vpEnFe} en FE · Ver Panel VP →
                  </p>
                </button>
                <div className="bg-white border border-[#E5D9DF] rounded-2xl p-5 space-y-1">
                  <p className="text-xs font-medium text-[#614E59]">Correcciones pendientes</p>
                  <p className="font-mono text-3xl font-semibold text-[#7A1B3C] tabular-nums">
                    {kpis.pendientesCorr}
                  </p>
                </div>
                <div className="bg-white border border-[#E5D9DF] rounded-2xl p-5 space-y-1">
                  <p className="text-xs font-medium text-[#614E59]">Cambios de voto activos</p>
                  <p className="font-mono text-3xl font-semibold text-[#4C1736] tabular-nums">
                    {kpis.iniciadosVoto}
                  </p>
                </div>
              </div>

              {kpis.rutPorVerificar > 0 && (
                <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-sm text-[#78350F]">
                    <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                    <p>
                      Hay <strong>{kpis.rutPorVerificar}</strong>{' '}
                      {kpis.rutPorVerificar === 1 ? 'registro' : 'registros'} en el padrón con RUT
                      no verificable. Se mantienen visibles y muestran una alerta al ingresar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyUnverifiedRut(true);
                      setVisibleMemberLimit(100);
                      setActiveTab('padron');
                    }}
                    className="px-4 py-2 min-h-[40px] rounded-xl bg-[#B45309] text-white text-xs font-semibold hover:bg-[#92400E] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Ver registros con alerta
                  </button>
                </div>
              )}

              <div className="bg-white border border-[#E5D9DF] rounded-2xl p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#1D0E18]">
                  Acciones rápidas de puesta en marcha
                </h2>
                <p className="text-sm text-[#614E59] max-w-2xl leading-relaxed">
                  Puedes importar el Excel oficial del padrón (16 columnas exactas) o cargar el
                  conjunto de prueba con 8 militantes y RUTs chilenos válidos para simular consultas,
                  correcciones y doble chequeo de voto político.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleSeedDemo}
                    disabled={seeding}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#7A1B3C] text-white text-sm font-semibold hover:bg-[#5E142E] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Database className="w-4 h-4" />
                    {seeding ? 'Cargando datos de prueba…' : 'Cargar datos de demostración'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('importar')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#4C1736] text-white text-sm font-medium hover:bg-[#361128] transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Importar Excel / CSV
                  </button>
                  <button
                    type="button"
                    onClick={downloadPadronTemplate}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#E5D9DF] bg-white text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Descargar plantilla
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB: CORRECCIONES */}
          {activeTab === 'correcciones' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#F3ECF0] border border-[#E5D9DF]">
                  {(['pendiente', 'todas', 'aprobada', 'resuelta', 'rechazada'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setCorrFilter(st)}
                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          corrFilter === st
                            ? 'bg-white text-[#230B1A] shadow-xs'
                            : 'text-[#614E59] hover:text-[#230B1A]'
                        }`}
                      >
                        {st === 'todas' ? 'Todas' : CORRECTION_STATUS_LABELS[st]}
                      </button>
                    )
                  )}
                </div>

                <div className="relative sm:w-72">
                  <Search className="w-4 h-4 text-[#614E59] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={corrSearch}
                    onChange={(e) => setCorrSearch(e.target.value)}
                    placeholder="Buscar por RUT o nombre…"
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                  />
                </div>
              </div>

              {groupedCorrections.length === 0 ? (
                <div className="bg-white border border-[#E5D9DF] rounded-2xl p-8 text-center text-sm text-[#614E59]">
                  No hay solicitudes de corrección que coincidan con el filtro seleccionado.
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedCorrections.map((group) => {
                    const mergedEntries = Object.entries(group.mergedChanges);
                    return (
                      <article
                        key={group.groupKey}
                        className="bg-white border border-[#E5D9DF] rounded-2xl p-5 sm:p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#F0E7EC]">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#614E59]">
                              <span className="font-semibold text-[#7A1B3C]">
                                {group.tipo === 'incorporacion' ? 'Incorporación' : 'Corrección'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{CORRECTION_STATUS_LABELS[group.status]}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {mergedEntries.length}{' '}
                                {mergedEntries.length === 1
                                  ? 'campo modificado'
                                  : 'campos modificados'}
                              </span>
                              {group.requests.length > 1 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{group.requests.length} envíos consolidados</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{formatDateCL(group.createdAt)}</span>
                            </div>
                            <h3 className="font-display text-lg font-semibold text-[#1D0E18]">
                              {group.nombreReferencia}
                            </h3>
                            <p className="text-xs font-mono tabular-nums text-[#614E59]">
                              {group.rutFormateado}
                              {group.mailContacto ? ` · ${group.mailContacto}` : ''}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-[#614E59]">
                            {group.requests[group.requests.length - 1]?.id}
                          </span>
                        </div>

                        <div className="divide-y divide-[#F0E7EC]">
                          {mergedEntries.map(([fieldKey, diff]) => {
                            const isBirthDate = fieldKey === 'fechaNacimiento';
                            const oldDisplay = isBirthDate
                              ? formatBirthDateCL(diff.oldValue)
                              : diff.oldValue;
                            const newDisplay = isBirthDate
                              ? formatBirthDateCL(diff.newValue)
                              : diff.newValue;
                            return (
                              <div
                                key={fieldKey}
                                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
                              >
                                <span className="font-medium text-[#361128]">{diff.label}</span>
                                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                                  <span className="text-[#614E59] line-through">{oldDisplay}</span>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#7A1B3C]" />
                                  <span className="font-semibold text-[#7A1B3C]">{newDisplay}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {group.mergedComments.length > 0 && (
                          <div className="text-sm text-[#361128] bg-[#FAF7F9] border border-[#F0E7EC] rounded-xl px-3.5 py-2.5 space-y-1.5">
                            {group.mergedComments.map((comment, idx) => (
                              <p key={idx}>{comment}</p>
                            ))}
                          </div>
                        )}

                        <div className="space-y-3 pt-2">
                          <input
                            type="text"
                            value={adminNotes[group.groupKey] ?? group.latestNote}
                            onChange={(e) =>
                              setAdminNotes((prev) => ({
                                ...prev,
                                [group.groupKey]: e.target.value,
                              }))
                            }
                            placeholder="Nota interna de Secretaría General (opcional)"
                            className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#E5D9DF] bg-[#FAF7F9] text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                          />

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              disabled={busyId === group.groupKey}
                              onClick={() => void handleReviewCorrectionGroup(group, 'aprobada', true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#166534] text-white text-xs sm:text-sm font-medium hover:bg-[#14532D] disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Aprobar y aplicar al padrón
                            </button>
                            <button
                              type="button"
                              disabled={busyId === group.groupKey}
                              onClick={() => void handleReviewCorrectionGroup(group, 'resuelta', false)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-[#E5D9DF] bg-white text-xs sm:text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] disabled:opacity-50 cursor-pointer"
                            >
                              Marcar resuelta
                            </button>
                            <button
                              type="button"
                              disabled={busyId === group.groupKey}
                              onClick={() => void handleReviewCorrectionGroup(group, 'rechazada', false)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-[#DFB3C2] bg-[#FAF0F3] text-xs sm:text-sm font-medium text-[#7A1B3C] hover:bg-[#F5E1E8] disabled:opacity-50 cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: CAMBIO DE VOTO POLÍTICO */}
          {activeTab === 'votos' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#F3ECF0] border border-[#E5D9DF]">
                  {(['todos', 'iniciado', 'en_revision', 'confirmado', 'archivado'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setVoteFilter(st)}
                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          voteFilter === st
                            ? 'bg-white text-[#230B1A] shadow-xs'
                            : 'text-[#614E59] hover:text-[#230B1A]'
                        }`}
                      >
                        {st === 'todos' ? 'Todos' : VOTE_CHANGE_STATUS_LABELS[st]}
                      </button>
                    )
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={filteredVoteChanges.length === 0}
                    onClick={() => exportVoteChangeRequests(filteredVoteChanges, 'csv')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#E5D9DF] bg-white text-xs font-semibold text-[#361128] hover:bg-[#F3ECF0] disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    disabled={filteredVoteChanges.length === 0}
                    onClick={() => exportVoteChangeRequests(filteredVoteChanges, 'xlsx')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#4C1736] text-white text-xs font-semibold hover:bg-[#361128] disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Excel (.xlsx)
                  </button>
                </div>
              </div>

              <div className="relative sm:w-80">
                <Search className="w-4 h-4 text-[#614E59] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={voteSearch}
                  onChange={(e) => setVoteSearch(e.target.value)}
                  placeholder="Filtrar por nombre, RUT, región o institución…"
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                />
              </div>

              <div className="bg-white border border-[#E5D9DF] rounded-2xl overflow-hidden">
                {filteredVoteChanges.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#614E59]">
                    No hay personas registradas en «Cambia tu voto político» con ese filtro.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5D9DF] bg-[#FAF7F9] text-[#614E59]">
                          <th className="py-3 px-4 font-medium">Militante / RUT</th>
                          <th className="py-3 px-4 font-medium">Región / Institución</th>
                          <th className="py-3 px-4 font-medium">Certificado</th>
                          <th className="py-3 px-4 font-medium">Fecha</th>
                          <th className="py-3 px-4 font-medium">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E7EC]">
                        {filteredVoteChanges.map((item) => (
                          <tr key={item.id} className="hover:bg-[#FAF7F9]">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#1D0E18]">{item.nombreCompleto}</p>
                              <p className="text-xs font-mono tabular-nums text-[#614E59]">
                                {item.rutFormateado}
                                {item.mail ? ` · ${item.mail}` : ''}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-[#361128]">
                              <p>{item.casaEstudios || '—'}</p>
                              <p className="text-xs text-[#614E59]">{item.region || '—'}</p>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-xs font-medium">
                              {item.certificadoConfirmado ? (
                                <span className="text-[#166534]">Confirmado</span>
                              ) : (
                                <span className="text-[#7A1B3C]">Por confirmar</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-xs text-[#614E59]">
                              {formatDateCL(item.createdAt)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <select
                                aria-label={`Estado de ${item.nombreCompleto}`}
                                value={item.status}
                                disabled={busyId === item.id}
                                onChange={(e) =>
                                  void handleReviewVoteChange(
                                    item,
                                    e.target.value as VoteChangeStatus
                                  )
                                }
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#E5D9DF] bg-white text-xs font-medium text-[#1D0E18]"
                              >
                                {Object.entries(VOTE_CHANGE_STATUS_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: IMPORTAR */}
          {activeTab === 'importar' && (
            <AdminImportPanel
              existingRutKeys={existingRutKeys}
              votoPoliticoCount={votoPoliticoCount}
              adminEmail={user.email ?? PRIMARY_ADMIN_EMAIL}
              batches={batches}
              onImportComplete={loadAllAdminData}
            />
          )}

          {/* TAB: PADRÓN */}
          {activeTab === 'padron' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#614E59] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={padronSearch}
                    onChange={(e) => {
                      setPadronSearch(e.target.value);
                      setVisibleMemberLimit(100);
                    }}
                    placeholder="Buscar por nombre, RUT, casa de estudios o correo…"
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                  />
                </div>
                <select
                  value={padronRegionFilter}
                  onChange={(e) => {
                    setPadronRegionFilter(e.target.value);
                    setVisibleMemberLimit(100);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18]"
                >
                  <option value="">Todas las regiones</option>
                  {regionsAvailable.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyUnverifiedRut((prev) => !prev);
                    setVisibleMemberLimit(100);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    onlyUnverifiedRut
                      ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#92400E]'
                      : 'bg-white border-[#E5D9DF] text-[#361128] hover:bg-[#FAF7F9]'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  RUT por verificar ({kpis.rutPorVerificar})
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-[#614E59] tabular-nums">
                <span>
                  Mostrando {Math.min(visibleMemberLimit, filteredMembers.length)} de{' '}
                  {filteredMembers.length} registros
                  {filteredMembers.length !== members.length ? ` (total: ${members.length})` : ''}
                </span>
              </div>

              <div className="bg-white border border-[#E5D9DF] rounded-2xl overflow-hidden">
                {filteredMembers.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-[#614E59]">
                      No hay registros en el padrón que coincidan con tu búsqueda.
                    </p>
                    {members.length === 0 && (
                      <button
                        type="button"
                        onClick={handleSeedDemo}
                        disabled={seeding}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#7A1B3C] text-white text-sm font-medium cursor-pointer"
                      >
                        <Database className="w-4 h-4" />
                        Cargar datos de demostración
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0E7EC]">
                    {filteredMembers.slice(0, visibleMemberLimit).map((m) => {
                      const expanded = expandedMemberRut === m.rutKey;
                      const unverified = isMemberRutUnverified(m);
                      return (
                        <div key={m.rutKey} className="px-4 sm:px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMemberRut(expanded ? null : m.rutKey)
                            }
                            className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                          >
                            <div>
                              <p className="font-semibold text-sm text-[#1D0E18]">{m.nombre}</p>
                              <p className="text-xs text-[#614E59] flex flex-wrap gap-x-2">
                                <span
                                  className={`font-mono tabular-nums ${
                                    unverified ? 'text-[#B45309] font-semibold' : ''
                                  }`}
                                >
                                  {m.rut}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{m.region}</span>
                                <span aria-hidden="true">·</span>
                                <span>{m.casaEstudios}</span>
                              </p>
                            </div>
                            {unverified ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] whitespace-nowrap">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                RUT por verificar
                              </span>
                            ) : (
                              <span className="text-xs text-[#614E59] whitespace-nowrap">
                                Ver 16 datos
                              </span>
                            )}
                          </button>

                          {expanded && (
                            <div className="mt-4 pt-4 border-t border-[#F0E7EC] space-y-3">
                              {unverified && (
                                <div className="text-xs text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg px-3 py-2 flex items-center gap-2">
                                  <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                                  <span>
                                    Alerta de RUT:{' '}
                                    {m.rutAlerta || 'Dígito verificador no coincide o formato por revisar'}.
                                  </span>
                                </div>
                              )}
                              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
                                {PADRON_FIELDS.map((field) => {
                                  const isBirthDate = field.key === 'fechaNacimiento';
                                  const displayValue = isBirthDate
                                    ? formatBirthDateCL(m[field.key])
                                    : m[field.key] || '—';
                                  return (
                                    <div key={field.key}>
                                      <dt className="text-[#614E59]">
                                        {getPadronFieldLabel(field, m.tipoInstitucion)}
                                      </dt>
                                      <dd
                                        className={`font-medium text-[#1D0E18] break-words ${
                                          isBirthDate ? 'font-mono tabular-nums' : ''
                                        }`}
                                      >
                                        {displayValue}
                                      </dd>
                                    </div>
                                  );
                                })}
                              </dl>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {filteredMembers.length > visibleMemberLimit && (
                      <div className="p-4 flex justify-center bg-[#FAF7F9]">
                        <button
                          type="button"
                          onClick={() => setVisibleMemberLimit((prev) => prev + 100)}
                          className="px-5 py-2.5 min-h-[44px] rounded-xl border border-[#E5D9DF] bg-white text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
                        >
                          Mostrar 100 más ({filteredMembers.length - visibleMemberLimit} restantes)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: PANEL VP (PADRÓN DE VOTOS POLÍTICOS) */}
          {activeTab === 'panel_vp' && (
            <div className="space-y-4">
              {nonStrictVpCount > 0 && (
                <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-sm text-[#78350F]">
                    <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Hay {nonStrictVpCount}{' '}
                        {nonStrictVpCount === 1
                          ? 'registro con nombre completo antiguo'
                          : 'registros con nombre completo antiguo'}
                      </p>
                      <p className="text-xs text-[#92400E]">
                        Límpialos automáticamente al formato exacto Primer Apellido, Segundo
                        Apellido y Primer Nombre (mayúsculas y sin tildes) para habilitar la
                        búsqueda.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="Orden actual de los nombres en la nómina"
                      value={vpNormalizeOrder}
                      onChange={(e) =>
                        setVpNormalizeOrder(
                          e.target.value as 'apellidos_nombres' | 'nombres_apellidos'
                        )
                      }
                      className="min-h-[38px] px-3 rounded-lg border border-[#F59E0B] bg-white text-xs text-[#78350F]"
                    >
                      <option value="apellidos_nombres">Apellidos primero</option>
                      <option value="nombres_apellidos">Nombres primero</option>
                    </select>
                    <button
                      type="button"
                      disabled={normalizingVp}
                      onClick={() => void handleNormalizeVpRecords()}
                      className="px-4 py-2 min-h-[38px] rounded-lg bg-[#B45309] text-white text-xs font-semibold hover:bg-[#92400E] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {normalizingVp ? 'Limpiando nómina…' : 'Limpiar y normalizar'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#614E59] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={vpSearch}
                    onChange={(e) => {
                      setVpSearch(e.target.value);
                      setVisibleVpLimit(100);
                    }}
                    placeholder="Buscar por apellidos, nombres, región, frente o archivo…"
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                  />
                </div>
                <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#F3ECF0] border border-[#E5D9DF] self-start">
                  {(
                    [
                      { id: 'todos', label: `Todos (${vpRecords.length})` },
                      { id: 'en_fe', label: `En FE (${kpis.vpEnFe})` },
                      {
                        id: 'otros',
                        label: `Otro / Sin FE (${vpRecords.length - kpis.vpEnFe})`,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVpStatusFilter(opt.id);
                        setVisibleVpLimit(100);
                      }}
                      className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        vpStatusFilter === opt.id
                          ? 'bg-white text-[#230B1A] shadow-xs'
                          : 'text-[#614E59] hover:text-[#230B1A]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#614E59] tabular-nums">
                <span>
                  Mostrando {Math.min(visibleVpLimit, filteredVpRecords.length)} de{' '}
                  {filteredVpRecords.length} registros
                  {filteredVpRecords.length !== vpRecords.length
                    ? ` (total: ${vpRecords.length})`
                    : ''}
                </span>
              </div>

              <div className="bg-white border border-[#E5D9DF] rounded-2xl overflow-hidden">
                {filteredVpRecords.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-[#614E59]">
                      {vpRecords.length === 0
                        ? 'Aún no hay registros cargados en el Padrón de Votos Políticos.'
                        : 'No hay registros que coincidan con tu búsqueda.'}
                    </p>
                    {vpRecords.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('importar')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#7A1B3C] text-white text-sm font-medium hover:bg-[#5E142E] cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        Ir a cargar Nómina de Voto Político
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs sm:text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-[#E5D9DF] bg-[#FAF7F9] text-[#614E59]">
                            <th className="py-3 px-4 font-medium">Nombre registrado</th>
                            <th className="py-3 px-4 font-medium">Estado</th>
                            <th className="py-3 px-4 font-medium">Región</th>
                            <th className="py-3 px-4 font-medium">Frente / Detalle</th>
                            <th className="py-3 px-4 font-medium">Archivo fuente</th>
                            <th className="py-3 px-4 font-medium">Actualizado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0E7EC]">
                          {filteredVpRecords.slice(0, visibleVpLimit).map((rec) => (
                            <tr key={rec.nameKey} className="hover:bg-[#FAF7F9]">
                              <td className="py-3 px-4 font-mono text-xs font-medium text-[#1D0E18]">
                                {rec.nombreNormalizado}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                                {rec.enFrenteEstudiantil ? (
                                  <span className="text-[#166534]">Frente Estudiantil</span>
                                ) : (
                                  <span className="text-[#7A1B3C]">Otro / Sin FE</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-[#361128]">
                                {rec.region || '—'}
                              </td>
                              <td className="py-3 px-4 text-[#361128]">
                                {rec.frenteActual || '—'}
                              </td>
                              <td className="py-3 px-4 text-xs text-[#614E59]">
                                {rec.fuente || '—'}
                              </td>
                              <td className="py-3 px-4 text-xs text-[#614E59] whitespace-nowrap">
                                {formatDateCL(rec.updatedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {filteredVpRecords.length > visibleVpLimit && (
                      <div className="p-4 flex justify-center bg-[#FAF7F9] border-t border-[#F0E7EC]">
                        <button
                          type="button"
                          onClick={() => setVisibleVpLimit((prev) => prev + 100)}
                          className="px-5 py-2.5 min-h-[44px] rounded-xl border border-[#E5D9DF] bg-white text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
                        >
                          Mostrar 100 más ({filteredVpRecords.length - visibleVpLimit} restantes)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
