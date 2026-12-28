import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Info,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  getPadronFieldLabel,
  isSecundarioInstitution,
  PADRON_FIELDS,
  type PadronFields,
  type PadronMember,
  type PoliticalVoteRecord,
} from '../types/padron';
import {
  formatRut,
  formatRutInput,
  isValidRut,
  normalizeQueryRutKey,
} from '../utils/rut';
import {
  buildRegularizationEmailTemplate,
  FE_EMAIL,
  formatBirthDateCL,
  INCORPORACION_FORM_URL,
  normalizeUpperNoAccents,
  toStrictVoteLookupName,
} from '../utils/text';
import { lookupMemberByRut, lookupPoliticalVoteByName } from '../services/padronService';
import { CorrectionForm } from './CorrectionForm';
import { VoteChangeGuide } from './VoteChangeGuide';

type PublicStep = 'rut' | 'ficha' | 'corregir' | 'voto' | 'cambio_voto';

export function PublicPortal() {
  const [step, setStep] = useState<PublicStep>('rut');
  const [rutInput, setRutInput] = useState('');
  const [rutError, setRutError] = useState('');
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [queriedRut, setQueriedRut] = useState('');
  const [member, setMember] = useState<PadronMember | null>(null);

  // Progressive toggle inside ficha
  const [showAllFields, setShowAllFields] = useState(false);

  // Correction feedback
  const [correctionSuccess, setCorrectionSuccess] = useState<{
    folio: string;
    count: number;
  } | null>(null);
  const [submittedDraft, setSubmittedDraft] = useState<Partial<PadronFields>>({});

  // Political vote state
  const [doubleCheckInput, setDoubleCheckInput] = useState('');
  const [checkingVote, setCheckingVote] = useState(false);
  const [voteResult, setVoteResult] = useState<PoliticalVoteRecord | null>(null);
  const [voteCheckedManually, setVoteCheckedManually] = useState(false);
  const [showManualDoubleCheck, setShowManualDoubleCheck] = useState(false);
  const [voteError, setVoteError] = useState('');

  // Misc UI toggles
  const [copiedReg, setCopiedReg] = useState(false);

  const cleanedKey = normalizeQueryRutKey(rutInput);
  const rutLiveValid = cleanedKey.length >= 7 && isValidRut(rutInput);

  const resetToRut = () => {
    setStep('rut');
    setRutError('');
    setMember(null);
    setQueriedRut('');
    setShowAllFields(false);
    setCorrectionSuccess(null);
    setSubmittedDraft({});
    setVoteResult(null);
    setVoteCheckedManually(false);
    setShowManualDoubleCheck(false);
    setVoteError('');
  };

  const executeRutSearch = async (raw: string) => {
    setRutError('');
    setCorrectionSuccess(null);
    setSubmittedDraft({});
    setVoteResult(null);
    setVoteCheckedManually(false);
    setShowManualDoubleCheck(false);
    setVoteError('');
    setShowAllFields(false);

    const queryKey = normalizeQueryRutKey(raw);
    if (queryKey.length < 4) {
      setRutError('Ingresa tu RUT (al menos 4 caracteres) para consultar.');
      return;
    }

    const formatted = isValidRut(queryKey)
      ? formatRut(queryKey)
      : raw.trim().toUpperCase().slice(0, 32);
    setLoadingLookup(true);
    try {
      const found = await lookupMemberByRut(raw);
      setMember(found);
      setQueriedRut(found?.rut || formatted);
      if (found) {
        const formattedVoteName = toStrictVoteLookupName(found.nombre, 'nombres_apellidos');
        setDoubleCheckInput(formattedVoteName);
        // Cruce automático exclusivamente contra el Padrón de Voto Político (/votoPolitico)
        try {
          const voteMatch = await lookupPoliticalVoteByName(formattedVoteName);
          setVoteResult(voteMatch);
        } catch {
          // Si falla el cruce automático secundario, permitimos doble chequeo manual
          setVoteResult(null);
        }
      } else {
        setDoubleCheckInput('');
      }
      setStep('ficha');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      setRutError('No pudimos consultar el padrón. Intenta nuevamente.');
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeRutSearch(rutInput);
  };

  const handleOpenVoteStep = async () => {
    setVoteError('');
    const candidateName = (submittedDraft.nombre || member?.nombre || '').trim();
    if (candidateName && !voteCheckedManually) {
      const strictCandidate = toStrictVoteLookupName(candidateName, 'nombres_apellidos');
      setDoubleCheckInput(strictCandidate);
      setCheckingVote(true);
      try {
        const freshMatch = await lookupPoliticalVoteByName(strictCandidate);
        setVoteResult(freshMatch);
        setShowManualDoubleCheck(!freshMatch?.enFrenteEstudiantil);
      } catch {
        setShowManualDoubleCheck(true);
      } finally {
        setCheckingVote(false);
      }
    } else {
      setShowManualDoubleCheck(!voteResult?.enFrenteEstudiantil);
    }
    setStep('voto');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDoubleCheckVote = async (e: FormEvent) => {
    e.preventDefault();
    setVoteError('');
    const normalized = normalizeUpperNoAccents(doubleCheckInput);
    const tokens = normalized.split(' ').filter(Boolean);
    if (tokens.length !== 3) {
      setVoteError(
        'Ingresa únicamente tu primer apellido, segundo apellido y primer nombre (3 palabras, en mayúsculas y sin tildes).'
      );
      return;
    }
    setDoubleCheckInput(normalized);
    setCheckingVote(true);
    try {
      const record = await lookupPoliticalVoteByName(normalized);
      setVoteResult(record);
      setVoteCheckedManually(true);
    } catch (err) {
      console.error(err);
      setVoteError('No pudimos verificar el nombre en este momento.');
    } finally {
      setCheckingVote(false);
    }
  };

  // El estado de voto político SIEMPRE proviene del Padrón de Votos Políticos (/votoPolitico)
  const autoVoteInFE = Boolean(voteResult?.enFrenteEstudiantil);
  const autoVoteFoundOther = Boolean(voteResult && !voteResult.enFrenteEstudiantil);
  const manualVoteInFE = Boolean(voteCheckedManually && voteResult?.enFrenteEstudiantil);
  const confirmedInFE = voteCheckedManually ? manualVoteInFE : autoVoteInFE;
  const voteNotInFE =
    (voteCheckedManually && !manualVoteInFE) || (!voteCheckedManually && autoVoteFoundOther);

  const voteRegionFromNomina = (voteResult?.region || '').trim();
  const voteRegion =
    voteRegionFromNomina ||
    (submittedDraft.region || '').trim() ||
    (member?.region || '').trim();
  const voteComunaElectoral =
    (submittedDraft.comunaElectoral || '').trim() ||
    (member?.comunaElectoral || '').trim();
  const voteRegionSource: 'nomina' | 'padron' | 'none' = voteRegionFromNomina
    ? 'nomina'
    : voteRegion
      ? 'padron'
      : 'none';

  const memberRutNeedsReview = Boolean(
    member && (member.rutVerificado === false || !isValidRut(member.rut))
  );

  const regularizationTemplate = buildRegularizationEmailTemplate({
    rut: queriedRut || formatRut(rutInput),
    nombre: submittedDraft.nombre,
    mail: submittedDraft.mail,
    casaEstudios: submittedDraft.casaEstudios,
  });

  const handleCopyRegularization = async () => {
    try {
      await navigator.clipboard.writeText(
        `Para: ${regularizationTemplate.to}\nAsunto: ${regularizationTemplate.subject}\n\n${regularizationTemplate.body}`
      );
      setCopiedReg(true);
      window.setTimeout(() => setCopiedReg(false), 2200);
    } catch {
      setCopiedReg(false);
    }
  };

  // STEP 1: ULTRA-CLEAN RUT ENTRY
  if (step === 'rut') {
    return (
      <main
        id="consulta"
        className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-10 sm:py-16"
      >
        <div className="w-full max-w-xl space-y-6">
          {/* Compact banner with real community photo and rojimorado duotone wash */}
          <div className="relative h-52 sm:h-64 rounded-2xl overflow-hidden border border-[#DFC1E6]/80 bg-gradient-to-br from-[#3B0764] via-[#9B1C6F] to-[#C81E4B] shadow-[0_24px_60px_-24px_rgba(91,33,182,0.45)]">
            <img
              src="/assets/aistudio/152c3ef7-feff-40b9-a204-08ac5fa2c8c4_5ba20dd6.jpeg"
              alt="Militantes del Frente Estudiantil reunidos con pañuelos rojimorados"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-[50%_38%]"
            />
            <div className="absolute inset-0 bg-gradient-to-tr from-[#3B0764]/88 via-[#86198F]/42 to-[#E11D48]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1F102E]/88 via-transparent to-transparent" />
            <div className="relative h-full px-5 sm:px-6 flex flex-col justify-end pb-5 sm:pb-6 text-white">
              <p className="text-xs font-medium text-[#FCE7F3] tracking-wide">
                Secretaría General
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight drop-shadow-sm">
                Padrón Nacional
              </h1>
            </div>
          </div>

          {/* Primary focal card: only the RUT search */}
          <form
            onSubmit={handleSearchSubmit}
            className="card-fe-glass rounded-2xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1F102E]">
                Consulta tu registro con tu RUT
              </h2>
              <p className="text-sm text-[#5E4B6E]">
                Desde aquí podrás revisar tus datos, solicitar correcciones y verificar tu voto
                político si lo necesitas.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="rut-consulta" className="text-xs font-semibold text-[#311450]">
                  RUT chileno
                </label>
                {rutInput.trim().length > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      rutLiveValid ? 'text-[#166534]' : 'text-[#B45309]'
                    }`}
                  >
                    {rutLiveValid ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Válido
                      </>
                    ) : (
                      'DV por verificar (igual buscaremos)'
                    )}
                  </span>
                )}
              </div>

              <input
                id="rut-consulta"
                type="text"
                inputMode="text"
                autoComplete="off"
                autoFocus
                value={rutInput}
                onChange={(e) => {
                  setRutError('');
                  setRutInput(formatRutInput(e.target.value));
                }}
                placeholder="20.456.789-1"
                className="w-full min-h-[52px] px-4 rounded-xl border border-[#D9C6E8] bg-[#FAF6FD] text-lg font-mono tabular-nums text-[#1F102E] placeholder:text-[#9A85AB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:bg-white transition-colors"
              />
            </div>

            {rutError && (
              <div className="flex items-start gap-2 text-sm text-[#9F1239] bg-[#FFF1F5] border border-[#F3B8C8] rounded-xl px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{rutError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loadingLookup}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 rounded-xl btn-fe-gradient text-sm sm:text-base font-semibold disabled:opacity-60 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {loadingLookup ? 'Consultando…' : 'Consultar'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // SHARED CONTAINER FOR STEPS 2+
  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={
            step === 'corregir'
              ? () => setStep('ficha')
              : step === 'cambio_voto'
                ? () => setStep('voto')
                : step === 'voto'
                  ? () => setStep('ficha')
                  : resetToRut
          }
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#614E59] hover:text-[#1D0E18] min-h-[40px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {step === 'ficha'
            ? 'Consultar otro RUT'
            : step === 'corregir'
              ? 'Volver a mi ficha'
              : step === 'voto'
                ? 'Volver a mi ficha'
                : 'Volver a voto político'}
        </button>
        <span className="font-mono text-xs text-[#614E59] tabular-nums">{queriedRut}</span>
      </div>

      {/* STEP 2: FICHA RESULTADO */}
      {step === 'ficha' && (
        <section className="card-fe-glass rounded-2xl p-6 sm:p-8 space-y-6">
          {member ? (
            <>
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
                  <CheckCircle2 className="w-4 h-4" />
                  Inscrito/a en el Padrón Nacional
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1D0E18]">
                  {member.nombre}
                </h1>
                <p className="text-sm text-[#614E59] flex flex-wrap gap-x-2">
                  <span>{member.pronombres || 'Sin pronombre'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{member.region || 'Sin región'}</span>
                </p>
              </div>

              {memberRutNeedsReview && (
                <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div className="text-sm text-[#78350F] space-y-2 flex-1">
                    <div>
                      <p className="font-semibold">
                        Alerta: tu RUT no pudo verificarse automáticamente
                      </p>
                      <p className="text-xs sm:text-sm mt-0.5 leading-relaxed">
                        El RUT registrado (<span className="font-mono font-semibold">{member.rut}</span>)
                        presenta una observación: {member.rutAlerta || 'dígito verificador no coincide o formato por revisar'}.
                        Tu ficha sigue disponible; por favor solicita corregirlo para regularizar tu registro.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCorrectionSuccess(null);
                        setStep('corregir');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#92400E] hover:text-[#78350F] underline underline-offset-2 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Corregir mi RUT y datos ahora
                    </button>
                  </div>
                </div>
              )}

              {correctionSuccess && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
                  <div className="text-sm text-[#14532D]">
                    <p className="font-semibold">
                      1 solicitud de corrección enviada ({correctionSuccess.count}{' '}
                      {correctionSuccess.count === 1 ? 'campo incluido' : 'campos incluidos'})
                    </p>
                    <p className="text-xs mt-0.5">
                      Folio: <span className="font-mono font-semibold">{correctionSuccess.folio}</span>
                    </p>
                  </div>
                </div>
              )}

              {/* Compact summary of key fields */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-[#F0E7EC] text-sm">
                <div>
                  <dt className="text-xs text-[#614E59]">Casa de Estudios</dt>
                  <dd className="font-medium text-[#1D0E18] mt-0.5">
                    {member.casaEstudios || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#614E59]">
                    {isSecundarioInstitution(member.tipoInstitucion) ? 'Nivel' : 'Carrera o Nivel'}
                  </dt>
                  <dd className="font-medium text-[#1D0E18] mt-0.5">
                    {member.carreraNivel || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#614E59]">Cargo Interno</dt>
                  <dd className="font-medium text-[#1D0E18] mt-0.5">
                    {member.cargoInterno || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#614E59]">Comuna Electoral</dt>
                  <dd className="font-medium text-[#1D0E18] mt-0.5">
                    {member.comunaElectoral || '—'}
                  </dd>
                </div>
              </dl>

              {/* Expandable full 16 fields (always visible without masking so user can verify & correct) */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setShowAllFields((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4C1736] hover:text-[#7A1B3C] cursor-pointer"
                >
                  {showAllFields ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      Ocultar detalle completo
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      Ver mis 16 datos completos (incluye correo, teléfono y emergencia)
                    </>
                  )}
                </button>

                {showAllFields && (
                  <dl className="rounded-xl bg-[#FAF7F9] border border-[#E5D9DF] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    {PADRON_FIELDS.map((field) => (
                      <div key={field.key}>
                        <dt className="text-xs text-[#614E59]">
                          {getPadronFieldLabel(field, member.tipoInstitucion)}
                        </dt>
                        <dd
                          className={`font-medium text-[#1D0E18] mt-0.5 break-words ${
                            field.key === 'rut' ||
                            field.key === 'generacion' ||
                            field.key === 'fechaNacimiento'
                              ? 'font-mono tabular-nums'
                              : ''
                          }`}
                        >
                          {field.key === 'fechaNacimiento'
                            ? formatBirthDateCL(member[field.key])
                            : member[field.key] || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {/* Next Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  disabled={checkingVote}
                  onClick={() => void handleOpenVoteStep()}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl btn-fe-gradient text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {checkingVote ? 'Consultando voto…' : 'Verificar mi voto político'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCorrectionSuccess(null);
                    setStep('corregir');
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl border border-[#DFCFEA] bg-white/90 text-sm font-medium text-[#311450] hover:bg-[#F3E9F9] transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  Corregir datos
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A1B3C]">
                  <AlertCircle className="w-4 h-4" />
                  RUT no encontrado
                </p>
                <h1 className="font-display text-2xl font-bold text-[#1D0E18]">
                  No figuras en el Padrón Nacional
                </h1>
                <p className="text-sm text-[#614E59] leading-relaxed">
                  No encontramos registro para <span className="font-mono font-medium text-[#1D0E18]">{queriedRut}</span>.
                  {!isValidRut(queriedRut)
                    ? ' Además, revisa el dígito verificador ingresado por si hubo un error de tipeo.'
                    : ''}{' '}
                  Completa el formulario oficial para solicitar tu incorporación o verifica tu voto
                  político.
                </p>
              </div>

              {correctionSuccess && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
                  <div className="text-sm text-[#14532D]">
                    <p className="font-semibold">Solicitud de incorporación enviada</p>
                    <p className="text-xs mt-0.5">
                      Folio: <span className="font-mono font-semibold">{correctionSuccess.folio}</span>
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3">
                <a
                  href={INCORPORACION_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl btn-fe-gradient text-sm font-semibold"
                >
                  <UserPlus className="w-4 h-4" />
                  Solicitar incorporación en formulario
                  <ExternalLink className="w-3.5 h-3.5 opacity-90" />
                </a>
                <button
                  type="button"
                  disabled={checkingVote}
                  onClick={() => void handleOpenVoteStep()}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl border border-[#DFCFEA] bg-white/90 text-sm font-medium text-[#311450] hover:bg-[#F3E9F9] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {checkingVote ? 'Consultando voto…' : 'Verificar voto político'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs text-[#614E59]">
                  <a
                    href={regularizationTemplate.mailtoUrl}
                    className="inline-flex items-center gap-1.5 hover:text-[#7A1B3C]"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Escribir a {FE_EMAIL}
                  </a>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleCopyRegularization}
                    className="inline-flex items-center gap-1.5 hover:text-[#7A1B3C] cursor-pointer"
                  >
                    {copiedReg ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedReg ? 'Correo copiado' : 'Copiar plantilla'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STEP 3: CORRECTION / INCORPORATION FORM */}
      {step === 'corregir' && (
        <section className="card-fe-glass rounded-2xl p-6 sm:p-8">
          <CorrectionForm
            mode={member ? 'correccion' : 'incorporacion'}
            rutFormateado={member?.rut || queriedRut}
            initialMember={member}
            onCancel={() => setStep('ficha')}
            onSubmitted={(folio, count, draft) => {
              setCorrectionSuccess({ folio, count });
              setSubmittedDraft(draft);
              setStep('ficha');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </section>
      )}

      {/* STEP 4: POLITICAL VOTE VERIFICATION */}
      {step === 'voto' && (
        <section className="card-fe-glass rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#1D0E18]">
              Voto político
            </h1>
            <p className="text-sm text-[#614E59]">
              Consulta realizada directamente contra el Padrón de Votos Políticos.
            </p>
          </div>

          {/* Automatic result strictly from /votoPolitico */}
          {!voteCheckedManually && (
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 ${
                autoVoteInFE
                  ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                  : autoVoteFoundOther
                    ? 'border-[#DFB3C2] bg-[#FAF0F3]'
                    : 'border-[#E5D9DF] bg-[#FAF7F9]'
              }`}
            >
              {autoVoteInFE ? (
                <ShieldCheck className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    autoVoteFoundOther ? 'text-[#7A1B3C]' : 'text-[#614E59]'
                  }`}
                />
              )}
              <div className="text-sm space-y-1.5 flex-1">
                <p className="font-semibold text-[#1D0E18]">
                  {autoVoteInFE
                    ? 'Confirmado en Frente Estudiantil'
                    : autoVoteFoundOther
                      ? 'Registrado en otro frente / sin voto FE'
                      : 'Sin coincidencia automática en el Padrón de Votos Políticos'}
                </p>
                <p className="text-[#614E59]">
                  {autoVoteInFE
                    ? `Cruce exacto en nómina de voto político: ${voteResult?.nombreNormalizado}.`
                    : autoVoteFoundOther
                      ? `Cruce exacto: ${voteResult?.nombreNormalizado} figura en ${voteResult?.frenteActual}.`
                      : 'Ingresa únicamente tu primer apellido, segundo apellido y primer nombre (mayúsculas y sin tildes).'}
                </p>
                {(autoVoteInFE || autoVoteFoundOther) && (
                  <div className="pt-1 flex items-start gap-1.5 text-xs sm:text-sm text-[#230B1A]">
                    <MapPin className="w-4 h-4 text-[#7A1B3C] shrink-0 mt-0.5" />
                    <div>
                      {voteRegion ? (
                        <>
                          <span>
                            Región de tu voto político:{' '}
                            <strong className="font-semibold">{voteRegion}</strong>
                          </span>
                          {voteComunaElectoral && (
                            <span className="text-[#614E59]">
                              {' '}
                              · Comuna electoral: {voteComunaElectoral}
                            </span>
                          )}
                          {voteRegionSource === 'padron' && (
                            <span className="block text-xs text-[#614E59] mt-0.5">
                              Según la región registrada en el Padrón Nacional (el voto político se
                              establece en la región electoral).
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[#614E59]">
                          Región electoral no informada en el registro. Si necesitas verificarla,
                          escríbele a tu encargade orgánico.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Double check input: shown automatically when not confirmed in FE, or toggled */}
          {!showManualDoubleCheck && autoVoteInFE && !voteCheckedManually ? (
            <button
              type="button"
              onClick={() => setShowManualDoubleCheck(true)}
              className="text-sm font-medium text-[#4C1736] hover:text-[#7A1B3C] underline underline-offset-2 cursor-pointer"
            >
              Realizar doble chequeo manual
            </button>
          ) : (
            <form onSubmit={handleDoubleCheckVote} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="vote-name-check"
                  className="text-sm font-semibold text-[#361128] block"
                >
                  Primer Apellido, Segundo Apellido y Primer Nombre (MAYÚSCULAS y SIN TILDES)
                </label>
                <p className="text-xs text-[#614E59]">
                  El buscador funciona únicamente con esas 3 palabras, en ese orden y sin segundo
                  nombre.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="vote-name-check"
                  type="text"
                  value={doubleCheckInput}
                  onChange={(e) => {
                    setVoteError('');
                    setDoubleCheckInput(e.target.value.toUpperCase());
                  }}
                  placeholder="MUNOZ VERA CAMILA"
                  className="flex-1 min-h-[48px] px-4 rounded-xl border border-[#D4C3CC] bg-[#FAF7F9] text-sm sm:text-base font-medium uppercase tracking-wide text-[#1D0E18] placeholder:text-[#988490] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C] focus-visible:bg-white"
                />
                <button
                  type="submit"
                  disabled={checkingVote}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#4C1736] text-white text-sm font-semibold hover:bg-[#361128] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-4 h-4" />
                  {checkingVote ? 'Buscando…' : 'Verificar'}
                </button>
              </div>
              {doubleCheckInput.trim().length > 0 && (
                <p className="text-xs text-[#614E59]">
                  Búsqueda normalizada:{' '}
                  <span className="font-mono font-medium text-[#361128]">
                    {normalizeUpperNoAccents(doubleCheckInput)}
                  </span>
                </p>
              )}
              {voteError && <p className="text-sm text-[#7A1B3C] font-medium">{voteError}</p>}
            </form>
          )}

          {/* Manual result */}
          {voteCheckedManually && (
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 ${
                manualVoteInFE
                  ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                  : 'border-[#DFB3C2] bg-[#FAF0F3]'
              }`}
            >
              {manualVoteInFE ? (
                <CheckCircle2 className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-[#7A1B3C] shrink-0 mt-0.5" />
              )}
              <div className="text-sm space-y-1.5 flex-1">
                <p
                  className={`font-semibold ${
                    manualVoteInFE ? 'text-[#14532D]' : 'text-[#7A1B3C]'
                  }`}
                >
                  {manualVoteInFE
                    ? 'Confirmado en Frente Estudiantil'
                    : 'No figuras con voto político en el Frente Estudiantil'}
                </p>
                <p className="text-[#361128]">
                  {manualVoteInFE
                    ? `Registro verificado para ${voteResult?.nombreNormalizado}.`
                    : voteResult
                      ? `Figura actualmente en: ${voteResult.frenteActual}.`
                      : `No encontramos coincidencias exactas para ${normalizeUpperNoAccents(doubleCheckInput)}.`}
                </p>
                {voteResult && (
                  <div className="pt-1 flex items-start gap-1.5 text-xs sm:text-sm text-[#230B1A]">
                    <MapPin className="w-4 h-4 text-[#7A1B3C] shrink-0 mt-0.5" />
                    <div>
                      {voteRegion ? (
                        <>
                          <span>
                            Región de tu voto político:{' '}
                            <strong className="font-semibold">{voteRegion}</strong>
                          </span>
                          {voteComunaElectoral && (
                            <span className="text-[#614E59]">
                              {' '}
                              · Comuna electoral: {voteComunaElectoral}
                            </span>
                          )}
                          {voteRegionSource === 'padron' && (
                            <span className="block text-xs text-[#614E59] mt-0.5">
                              Según la región registrada en el Padrón Nacional (el voto político se
                              establece en la región electoral).
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[#614E59]">
                          Región electoral no informada en el registro. Si necesitas verificarla,
                          escríbele a tu encargade orgánico.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Next button: disclaimer + "Cambia tu voto político" CTA only when needed */}
          {voteNotInFE && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DFC1E6] bg-gradient-to-br from-[#FFF1F5]/95 via-[#FAF0FC]/95 to-[#F3ECFF]/95 p-5 sm:p-6 space-y-4 shadow-[0_8px_28px_-12px_rgba(124,29,79,0.16)]">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#C81E4B]/15 to-[#6D28D9]/15 text-[#7C1D4F]">
                    <Info className="w-4 h-4" />
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-semibold text-[#1F102E] leading-snug">
                      Antes de cambiar tu voto político, ten en cuenta esto
                    </h3>
                    <p className="text-sm text-[#4A2B5E] leading-relaxed">
                      El <strong className="font-semibold text-[#1F102E]">voto político</strong> es
                      el espacio orgánico del Frente Amplio en el que estás habilitade para votar
                      en las elecciones internas del partido.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 pl-0 sm:pl-12 text-sm leading-relaxed text-[#4A2B5E]">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 shrink-0 text-[#9B1C6F] mt-1" />
                    <p>
                      <strong className="font-semibold text-[#1F102E]">
                        ¿Dónde está actualmente?
                      </strong>{' '}
                      Lo más probable es que siga asignado en tu{' '}
                      <strong className="font-semibold text-[#1F102E]">comuna electoral</strong>{' '}
                      (donde votas ante el Servel) o en otro frente si te inscribiste allí antes.{' '}
                      <strong className="font-semibold text-[#1F102E]">
                        El Frente Estudiantil no sabe exactamente dónde se encuentra hoy
                      </strong>
                      : en nuestros registros solo consta si lo tienes en el FE o no.
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-[#C81E4B] mt-1" />
                    <p>
                      <strong className="font-semibold text-[#1F102E]">
                        Requisito de firma ante el Servel:
                      </strong>{' '}
                      para tener voto político debes contar con tu{' '}
                      <strong className="font-semibold text-[#1F102E]">
                        firma oficial ante el Servel
                      </strong>
                      . Por lo tanto, si eres menor de edad no tienes voto político (a no ser que
                      cuentes con tu firma siendo menor de edad).
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#6D28D9] mt-1" />
                    <p>
                      <strong className="font-semibold text-[#1F102E]">
                        No es obligatorio, pero hace toda la diferencia.
                      </strong>{' '}
                      Puedes seguir participando y militando en el FE aunque no lo cambies, pero{' '}
                      <strong className="font-semibold text-[#1F102E]">
                        te recomendamos mucho traer tu voto al Frente Estudiantil
                      </strong>
                      . Es la forma de que el estudiantado tenga voz y peso real en el Frente
                      Amplio: te habilita para{' '}
                      <strong className="font-semibold text-[#1F102E]">
                        votar por la Directiva Nacional, el Comité Central y las duplas regionales
                      </strong>
                      , decidiendo directamente quiénes lideran y representan nuestro proyecto.
                    </p>
                  </div>
                </div>

                <p className="pl-0 sm:pl-12 text-xs font-medium text-[#7C1D4F]">
                  Hacer el cambio toma solo unos minutos y aquí mismo te guiamos paso a paso.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStep('cambio_voto');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl btn-fe-gradient text-sm font-semibold cursor-pointer"
              >
                Cambia tu voto político
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {confirmedInFE && (
            <button
              type="button"
              onClick={resetToRut}
              className="w-full inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-[#DFCFEA] bg-white/90 text-sm font-medium text-[#311450] hover:bg-[#F3E9F9] transition-colors cursor-pointer"
            >
              Finalizar y consultar otro RUT
            </button>
          )}
        </section>
      )}

      {/* STEP 5: VOTE CHANGE GUIDE (only rendered when needed!) */}
      {step === 'cambio_voto' && (
        <section className="card-fe-glass rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-[#230B1A]">
              Cambia tu voto político
            </h1>
            <p className="text-sm text-[#614E59]">
              Envía este correo para solicitar el cambio al Frente Estudiantil y avisa a Secretaría
              General.
            </p>
          </div>
          <VoteChangeGuide
            rutFormateado={queriedRut}
            nombreInicial={submittedDraft.nombre || member?.nombre || doubleCheckInput}
            mailInicial={submittedDraft.mail || member?.mail || ''}
            casaEstudiosInicial={submittedDraft.casaEstudios || member?.casaEstudios || ''}
            regionInicial={submittedDraft.region || member?.region || ''}
            enPadron={Boolean(member)}
            estadoPrevioVoto={
              voteResult
                ? voteResult.frenteActual
                : voteCheckedManually
                  ? 'Sin coincidencia en Padrón de Votos Políticos'
                  : 'Sin registro en Padrón de Votos Políticos'
            }
          />
        </section>
      )}
    </main>
  );
}
