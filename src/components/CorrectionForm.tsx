import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Lock, Send, X } from 'lucide-react';
import {
  getPadronFieldLabel,
  getPadronFieldPlaceholder,
  PADRON_FIELDS,
  REGIONES_CHILE,
  TIPOS_INSTITUCION,
  type FieldChangeDiff,
  type PadronFields,
  type PadronMember,
} from '../types/padron';
import { submitCorrectionRequest } from '../services/padronService';
import { isValidRut } from '../utils/rut';
import { normalizeDateToISO } from '../utils/text';

interface CorrectionFormProps {
  mode: 'correccion' | 'incorporacion';
  rutFormateado: string;
  initialMember?: PadronMember | null;
  onCancel: () => void;
  onSubmitted: (folio: string, changesCount: number, updatedDraft: Partial<PadronFields>) => void;
}

export function CorrectionForm({
  mode,
  rutFormateado,
  initialMember,
  onCancel,
  onSubmitted,
}: CorrectionFormProps) {
  const [draft, setDraft] = useState<PadronFields>(() => ({
    region: initialMember?.region ?? '',
    nombre: initialMember?.nombre ?? '',
    pronombres: initialMember?.pronombres ?? '',
    tipoInstitucion: initialMember?.tipoInstitucion ?? '',
    casaEstudios: initialMember?.casaEstudios ?? '',
    carreraNivel: initialMember?.carreraNivel ?? '',
    generacion: initialMember?.generacion ?? '',
    cargoInterno: initialMember?.cargoInterno ?? '',
    cargoExterno: initialMember?.cargoExterno ?? '',
    rut: rutFormateado,
    mail: initialMember?.mail ?? '',
    telefonoContacto: initialMember?.telefonoContacto ?? '',
    fechaNacimiento: normalizeDateToISO(initialMember?.fechaNacimiento ?? ''),
    comunaResidencia: initialMember?.comunaResidencia ?? '',
    comunaElectoral: initialMember?.comunaElectoral ?? '',
    contactoEmergencia: initialMember?.contactoEmergencia ?? '',
  }));

  const [comentario, setComentario] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const rutEditable =
    mode === 'correccion' &&
    (initialMember?.rutVerificado === false || !isValidRut(rutFormateado));

  const computedChanges: Record<string, FieldChangeDiff> = {};
  for (const field of PADRON_FIELDS) {
    const canEdit = field.key === 'rut' ? rutEditable : field.editable;
    if (!canEdit) continue;
    const oldVal = (field.key === 'rut' ? initialMember?.rut ?? rutFormateado : initialMember?.[field.key] ?? '').trim();
    const newVal = (draft[field.key] ?? '').trim();
    if (oldVal !== newVal) {
      computedChanges[field.key] = {
        label: getPadronFieldLabel(field, draft.tipoInstitucion),
        oldValue: oldVal || '—',
        newValue: newVal || '—',
      };
    }
  }

  const changeEntries = Object.entries(computedChanges);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'incorporacion' && !draft.nombre.trim()) {
      setError('Ingresa tu nombre completo para enviar la solicitud de incorporación.');
      return;
    }

    if (changeEntries.length === 0) {
      setError('Modifica al menos un campo antes de enviar tu solicitud.');
      return;
    }

    setSubmitting(true);
    try {
      const folio = await submitCorrectionRequest({
        rut: rutFormateado,
        nombreReferencia: draft.nombre || initialMember?.nombre || 'Militante',
        mailContacto: draft.mail || initialMember?.mail || '',
        tipo: mode,
        comentario,
        changes: computedChanges,
      });
      onSubmitted(folio, changeEntries.length, draft);
    } catch (err) {
      setError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos registrar la solicitud. Verifica los datos e intenta nuevamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5D7EE]">
        <div>
          <h3 className="font-display text-xl font-semibold text-[#1F102E]">
            {mode === 'correccion'
              ? 'Solicitar corrección de datos'
              : 'Solicitar incorporación al padrón'}
          </h3>
          <p className="text-sm text-[#614E59] mt-1 max-w-2xl">
            {mode === 'correccion'
              ? 'Edita únicamente los campos que necesiten actualización. Guardaremos el historial entre el valor actual y el nuevo para revisión de Secretaría General.'
              : 'Completa tus datos para que Secretaría General evalúe tu incorporación o regularización en el Padrón Nacional.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#E5D9DF] text-sm font-medium text-[#614E59] hover:text-[#1D0E18] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
          Cancelar
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PADRON_FIELDS.map((field) => {
          const isChanged = Boolean(computedChanges[field.key]);
          const isRut = field.key === 'rut' && !rutEditable;
          const isUnverifiedRutField = field.key === 'rut' && rutEditable;
          return (
            <div key={field.key} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`corr-${field.key}`}
                  className="text-xs font-semibold text-[#361128] flex items-center gap-1.5"
                >
                  {getPadronFieldLabel(field, draft.tipoInstitucion)}
                  {isRut && <Lock className="w-3 h-3 text-[#614E59]" />}
                </label>
                {isRut ? (
                  <span className="text-xs text-[#614E59]">No editable</span>
                ) : isChanged ? (
                  <span className="text-xs font-medium text-[#7A1B3C]">Modificado</span>
                ) : isUnverifiedRutField ? (
                  <span className="text-xs font-medium text-[#B45309]">Por verificar</span>
                ) : null}
              </div>

              {field.key === 'region' ? (
                <select
                  id={`corr-${field.key}`}
                  value={draft.region}
                  onChange={(e) => setDraft((prev) => ({ ...prev, region: e.target.value }))}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm bg-white text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C] ${
                    isChanged ? 'border-[#7A1B3C]' : 'border-[#E5D9DF]'
                  }`}
                >
                  <option value="">Selecciona una región</option>
                  {REGIONES_CHILE.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                  {draft.region && !REGIONES_CHILE.includes(draft.region) && (
                    <option value={draft.region}>{draft.region}</option>
                  )}
                </select>
              ) : field.key === 'tipoInstitucion' ? (
                <select
                  id={`corr-${field.key}`}
                  value={draft.tipoInstitucion}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, tipoInstitucion: e.target.value }))
                  }
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm bg-white text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C] ${
                    isChanged ? 'border-[#7A1B3C]' : 'border-[#E5D9DF]'
                  }`}
                >
                  <option value="">Selecciona tipo de institución</option>
                  {TIPOS_INSTITUCION.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {tipo}
                    </option>
                  ))}
                  {draft.tipoInstitucion &&
                    !TIPOS_INSTITUCION.includes(draft.tipoInstitucion) && (
                      <option value={draft.tipoInstitucion}>{draft.tipoInstitucion}</option>
                    )}
                </select>
              ) : (
                <input
                  id={`corr-${field.key}`}
                  type={
                    field.key === 'mail'
                      ? 'email'
                      : field.key === 'fechaNacimiento'
                        ? 'date'
                        : 'text'
                  }
                  disabled={isRut}
                  maxLength={field.maxLength}
                  value={draft[field.key]}
                  placeholder={getPadronFieldPlaceholder(field, draft.tipoInstitucion)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C] ${
                    isRut
                      ? 'bg-[#F3ECF0] border-[#E5D9DF] text-[#614E59] font-mono tabular-nums cursor-not-allowed'
                      : isChanged
                        ? 'bg-white border-[#7A1B3C] text-[#1D0E18]'
                        : isUnverifiedRutField
                          ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#1D0E18] font-mono tabular-nums'
                          : 'bg-white border-[#E5D9DF] text-[#1D0E18]'
                  }`}
                />
              )}
              {isUnverifiedRutField && (
                <p className="text-xs text-[#92400E]">
                  Tu RUT no pudo verificarse automáticamente; puedes corregirlo aquí.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="corr-comentario" className="text-xs font-semibold text-[#361128]">
          Comentario adicional para Secretaría General (opcional)
        </label>
        <textarea
          id="corr-comentario"
          rows={3}
          maxLength={1000}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          placeholder="Ej. Me cambié de carrera en marzo o actualicé mi correo personal."
          className="w-full p-3.5 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
        />
        <span className="text-xs text-[#614E59] tabular-nums self-end">
          {comentario.length}/1000
        </span>
      </div>

      {changeEntries.length > 0 && (
        <div className="rounded-xl border border-[#E5D9DF] bg-[#FAF7F9] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#361128]">
            <CheckCircle2 className="w-4 h-4 text-[#7A1B3C]" />
            <span>
              Resumen de cambios por enviar ({changeEntries.length}{' '}
              {changeEntries.length === 1 ? 'campo' : 'campos'})
            </span>
          </div>
          <div className="divide-y divide-[#E5D9DF]">
            {changeEntries.map(([key, diff]) => (
              <div
                key={key}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <span className="font-medium text-[#1D0E18]">{diff.label}</span>
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="text-[#614E59] line-through">{diff.oldValue}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#7A1B3C] shrink-0" />
                  <span className="font-medium text-[#7A1B3C]">{diff.newValue}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm font-medium text-[#7A1B3C] bg-[#FAF0F3] border border-[#E4B8C7] rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-3 min-h-[44px] rounded-xl border border-[#E5D9DF] bg-white text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
        >
          Volver
        </button>
        <button
          type="submit"
          disabled={submitting || changeEntries.length === 0}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl btn-fe-gradient text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <Send className="w-4 h-4" />
          {submitting ? 'Enviando solicitud…' : 'Enviar solicitud de corrección'}
        </button>
      </div>
    </form>
  );
}
