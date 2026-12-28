import { useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Trash2,
  Upload,
} from 'lucide-react';
import { PADRON_FIELDS, type PadronFields, type ImportBatch } from '../types/padron';
import {
  autoDetectColumnMapping,
  buildPadronPreview,
  buildVotePreview,
  downloadPadronTemplate,
  parseSpreadsheetFile,
  type ColumnMapping,
  type ParsedSpreadsheet,
} from '../utils/excel';
import {
  importPadronRows,
  importPoliticalVoteRows,
  resetManagedCollection,
} from '../services/padronService';
import { formatBirthDateCL, formatDateCL } from '../utils/text';

interface AdminImportPanelProps {
  existingRutKeys: Set<string>;
  votoPoliticoCount: number;
  adminEmail: string;
  batches: ImportBatch[];
  onImportComplete: () => Promise<void>;
}

type ImportMode = 'padron' | 'voto_politico';

export function AdminImportPanel({
  existingRutKeys,
  votoPoliticoCount,
  adminEmail,
  batches,
  onImportComplete,
}: AdminImportPanelProps) {
  const [mode, setMode] = useState<ImportMode>('padron');
  const [parsed, setParsed] = useState<ParsedSpreadsheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [updateVotesFromFile, setUpdateVotesFromFile] = useState(false);
  const [replaceExisting, setReplaceExisting] = useState(false);

  // Vote-only file mapping
  const [splitVoteName, setSplitVoteName] = useState(false);
  const [voteNombreCol, setVoteNombreCol] = useState('');
  const [voteNameOrder, setVoteNameOrder] = useState<'apellidos_nombres' | 'nombres_apellidos'>(
    'apellidos_nombres'
  );
  const [voteApPaternoCol, setVoteApPaternoCol] = useState('');
  const [voteApMaternoCol, setVoteApMaternoCol] = useState('');
  const [votePrimerNombreCol, setVotePrimerNombreCol] = useState('');
  const [voteFrenteCol, setVoteFrenteCol] = useState('');
  const [voteEstadoCol, setVoteEstadoCol] = useState('');
  const [voteRegionCol, setVoteRegionCol] = useState('');
  const [assumeAllFeWhenNoStatus, setAssumeAllFeWhenNoStatus] = useState(true);

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmResetTarget, setConfirmResetTarget] = useState<'padron' | 'votoPolitico' | null>(
    null
  );
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setResultMsg('');
    setParsing(true);
    try {
      const sheet = await parseSpreadsheetFile(file);
      setParsed(sheet);
      const detected = autoDetectColumnMapping(sheet.headers);
      setMapping(detected);
      const normHeaders = sheet.headers.map((h) => ({
        raw: h,
        norm: h
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase(),
      }));
      const apPat = normHeaders.find((h) => h.norm.includes('paterno'))?.raw ?? '';
      const apMat = normHeaders.find((h) => h.norm.includes('materno'))?.raw ?? '';
      const priNom =
        normHeaders.find(
          (h) => h.norm.includes('primer nombre') || h.norm === 'nombre 1' || h.norm === 'nombres'
        )?.raw ?? '';
      if (apPat && (apMat || priNom)) {
        setSplitVoteName(true);
        setVoteApPaternoCol(apPat);
        setVoteApMaternoCol(apMat);
        setVotePrimerNombreCol(priNom);
      } else {
        setSplitVoteName(false);
        setVoteApPaternoCol('');
        setVoteApMaternoCol('');
        setVotePrimerNombreCol('');
      }

      setVoteNombreCol(detected.padron.nombre || sheet.headers[0] || '');
      setVoteNameOrder('apellidos_nombres');
      setVoteFrenteCol(detected.frenteActualCol);
      setVoteEstadoCol(detected.votoPoliticoCol);
      setVoteRegionCol(detected.padron.region || '');
      setAssumeAllFeWhenNoStatus(!detected.frenteActualCol && !detected.votoPoliticoCol);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos leer el archivo. Usa formato .xlsx, .xls o .csv.'
      );
      setParsed(null);
      setMapping(null);
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const padronPreview = useMemo(() => {
    if (!parsed || !mapping || mode !== 'padron') return [];
    return buildPadronPreview(parsed.rows, mapping);
  }, [parsed, mapping, mode]);

  const votePreview = useMemo(() => {
    if (!parsed || mode !== 'voto_politico') return [];
    return buildVotePreview(parsed.rows, {
      nombreCol: voteNombreCol,
      nameOrder: voteNameOrder,
      splitNameCols: splitVoteName
        ? {
            apellidoPaterno: voteApPaternoCol,
            apellidoMaterno: voteApMaternoCol,
            primerNombre: votePrimerNombreCol,
          }
        : undefined,
      frenteCol: voteFrenteCol,
      estadoCol: voteEstadoCol,
      regionCol: voteRegionCol,
      assumeAllFeWhenNoStatus,
    });
  }, [
    parsed,
    mode,
    splitVoteName,
    voteNombreCol,
    voteNameOrder,
    voteApPaternoCol,
    voteApMaternoCol,
    votePrimerNombreCol,
    voteFrenteCol,
    voteEstadoCol,
    voteRegionCol,
    assumeAllFeWhenNoStatus,
  ]);

  const padronStats = useMemo(() => {
    const valid = padronPreview.filter((r) => !r.error && !r.isDuplicateInFile);
    const duplicates = padronPreview.filter((r) => r.isDuplicateInFile).length;
    const errors = padronPreview.filter((r) => Boolean(r.error)).length;
    const rutAlertas = valid.filter((r) => !r.rutVerificado).length;
    const existingCount = replaceExisting
      ? 0
      : valid.filter((r) => existingRutKeys.has(r.rutKey)).length;
    return {
      total: padronPreview.length,
      valid: valid.length,
      nuevos: valid.length - existingCount,
      actualizados: existingCount,
      rutAlertas,
      duplicates,
      errors,
    };
  }, [padronPreview, existingRutKeys, replaceExisting]);

  const voteStats = useMemo(() => {
    const valid = votePreview.filter((r) => !r.error && !r.isDuplicateInFile);
    return {
      total: votePreview.length,
      valid: valid.length,
      enFe: valid.filter((r) => r.enFrenteEstudiantil).length,
      duplicates: votePreview.filter((r) => r.isDuplicateInFile).length,
      errors: votePreview.filter((r) => Boolean(r.error)).length,
    };
  }, [votePreview]);

  const handleConfirmImport = async () => {
    if (!parsed) return;
    setError('');
    setResultMsg('');
    setImporting(true);
    try {
      if (mode === 'padron') {
        const res = await importPadronRows({
          rows: padronPreview,
          existingRutKeys: new Set(existingRutKeys),
          fileName: parsed.fileName,
          adminEmail,
          updateVotesFromFile,
          replaceExisting,
        });
        const wipedPrefix =
          res.eliminados > 0 ? `${res.eliminados} registros previos eliminados. ` : '';
        const alertSuffix =
          res.conAlertaRut > 0
            ? ` Se conservaron ${res.conAlertaRut} registros con alerta de RUT por verificar.`
            : '';
        setResultMsg(
          `${wipedPrefix}Importación completada: ${res.nuevos} nuevos, ${res.actualizados} actualizados y ${res.duplicados} duplicados omitidos.${alertSuffix}`
        );
      } else {
        const res = await importPoliticalVoteRows({
          rows: votePreview,
          fileName: parsed.fileName,
          adminEmail,
          replaceExisting,
        });
        const wipedPrefix =
          res.eliminados > 0 ? `${res.eliminados} registros previos eliminados. ` : '';
        setResultMsg(
          `${wipedPrefix}Nómina de voto político importada: ${res.nuevos} registros procesados y ${res.duplicados} duplicados omitidos.`
        );
      }
      setParsed(null);
      setMapping(null);
      setReplaceExisting(false);
      await onImportComplete();
    } catch (err) {
      setError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos completar la importación. Verifica permisos y vuelve a intentar.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!confirmResetTarget) return;
    setError('');
    setResultMsg('');
    setResetting(true);
    try {
      const deleted = await resetManagedCollection(confirmResetTarget);
      const label =
        confirmResetTarget === 'padron'
          ? 'Padrón Nacional'
          : 'nómina de voto político';
      setResultMsg(
        `Se vació ${label} correctamente (${deleted} ${deleted === 1 ? 'registro eliminado' : 'registros eliminados'}). Ya puedes cargar un nuevo archivo Excel.`
      );
      setConfirmResetTarget(null);
      setParsed(null);
      setMapping(null);
      await onImportComplete();
    } catch (err) {
      setError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos vaciar el registro. Verifica tus permisos y vuelve a intentar.'
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3ECF0] border border-[#E5D9DF] self-start">
          <button
            type="button"
            onClick={() => {
              setMode('padron');
              setResultMsg('');
            }}
            className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'padron'
                ? 'bg-white text-[#230B1A] shadow-xs'
                : 'text-[#614E59] hover:text-[#230B1A]'
            }`}
          >
            Padrón Nacional (16 columnas)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('voto_politico');
              setResultMsg('');
            }}
            className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'voto_politico'
                ? 'bg-white text-[#230B1A] shadow-xs'
                : 'text-[#614E59] hover:text-[#230B1A]'
            }`}
          >
            Nómina de Voto Político
          </button>
        </div>

        <button
          type="button"
          onClick={downloadPadronTemplate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#E5D9DF] bg-white text-sm font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          Descargar plantilla Excel
        </button>
      </div>

      {/* File Dropzone */}
      <label className="block border border-dashed border-[#C9A8DF] hover:border-[#9B1C6F] bg-white/80 backdrop-blur-md hover:bg-[#FAF3FD]/90 rounded-2xl p-8 text-center transition-all cursor-pointer shadow-[0_14px_38px_-26px_rgba(91,33,182,0.3)]">
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="sr-only"
        />
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#C81E4B]/14 via-[#9B1C6F]/14 to-[#5B21B6]/16 text-[#9B1C6F] flex items-center justify-center mx-auto mb-3">
          <Upload className="w-6 h-6" />
        </div>
        <p className="font-display text-lg font-semibold text-[#1F102E]">
          {parsing
            ? 'Analizando archivo…'
            : mode === 'padron'
              ? 'Selecciona el archivo Excel o CSV del Padrón Nacional'
              : 'Selecciona el archivo Excel o CSV de Voto Político'}
        </p>
        <p className="text-sm text-[#614E59] mt-1">
          Formatos soportados: .xlsx, .xls y .csv. El procesamiento y mapeo se realiza localmente
          antes de guardar.
        </p>
      </label>

      {/* Standalone Reset Controls */}
      <div className="bg-white border border-[#E5D9DF] rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#1D0E18]">Reiniciar registros actuales</p>
            <p className="text-xs text-[#614E59] tabular-nums">
              Cargados actualmente: <strong className="text-[#1D0E18]">{existingRutKeys.size}</strong>{' '}
              en Padrón Nacional y <strong className="text-[#1D0E18]">{votoPoliticoCount}</strong> en
              Padrón de Votos Políticos. Son registros independientes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={resetting || importing}
              onClick={() => {
                setError('');
                setResultMsg('');
                setConfirmResetTarget('padron');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#DFB3C2] bg-[#FAF0F3] text-xs font-medium text-[#7A1B3C] hover:bg-[#F5E1E8] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Vaciar padrón actual
            </button>
            <button
              type="button"
              disabled={resetting || importing}
              onClick={() => {
                setError('');
                setResultMsg('');
                setConfirmResetTarget('votoPolitico');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#E5D9DF] bg-[#FAF7F9] text-xs font-medium text-[#361128] hover:bg-[#F3ECF0] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Vaciar nómina de voto político
            </button>
          </div>
        </div>

        {confirmResetTarget && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#F0E7EC] bg-[#FAF0F3] rounded-xl px-4 py-3">
            <p className="text-xs sm:text-sm text-[#7A1B3C] font-medium">
              {confirmResetTarget === 'padron'
                ? '¿Confirmas eliminar todos los registros del Padrón Nacional? Esta acción no se puede deshacer.'
                : '¿Confirmas eliminar toda la nómina de voto político? Esta acción no se puede deshacer.'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="px-3.5 py-2 min-h-[38px] rounded-lg bg-[#7A1B3C] text-white text-xs font-semibold hover:bg-[#5E142E] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {resetting ? 'Vaciando…' : 'Sí, vaciar ahora'}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmResetTarget(null)}
                className="px-3.5 py-2 min-h-[38px] rounded-lg border border-[#DFB3C2] bg-white text-xs font-medium text-[#361128] hover:bg-[#FAF7F9] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 text-sm text-[#7A1B3C] bg-[#FAF0F3] border border-[#DFB3C2] rounded-xl px-4 py-3">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {resultMsg && (
        <div className="flex items-start gap-2.5 text-sm text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{resultMsg}</span>
        </div>
      )}

      {/* Mapping & Preview */}
      {parsed && (
        <div className="bg-white border border-[#E5D9DF] rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5D9DF]">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-[#7A1B3C]" />
              <div>
                <p className="text-sm font-semibold text-[#1D0E18]">{parsed.fileName}</p>
                <p className="text-xs text-[#614E59] tabular-nums">
                  {parsed.rows.length} filas · {parsed.headers.length} columnas detectadas
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setParsed(null);
                setMapping(null);
              }}
              className="text-xs font-medium text-[#614E59] hover:text-[#7A1B3C] cursor-pointer"
            >
              Cambiar archivo
            </button>
          </div>

          {mode === 'padron' && mapping ? (
            <>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#361128]">
                  Mapeo de columnas (16 campos oficiales + voto político opcional)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {PADRON_FIELDS.map((field) => (
                    <div key={field.key} className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-[#614E59]">
                        {field.label}
                        {(field.key === 'rut' || field.key === 'nombre') && (
                          <span className="text-[#7A1B3C]"> *</span>
                        )}
                      </label>
                      <select
                        value={mapping.padron[field.key]}
                        onChange={(e) =>
                          setMapping((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  padron: {
                                    ...prev.padron,
                                    [field.key as keyof PadronFields]: e.target.value,
                                  },
                                }
                              : prev
                          )
                        }
                        className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-xs sm:text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                      >
                        <option value="">— Sin mapear —</option>
                        {parsed.headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-[#614E59]">
                      Voto Político (opcional)
                    </label>
                    <select
                      value={mapping.votoPoliticoCol}
                      onChange={(e) =>
                        setMapping((prev) =>
                          prev ? { ...prev, votoPoliticoCol: e.target.value } : prev
                        )
                      }
                      className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-xs sm:text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                    >
                      <option value="">— No incluido —</option>
                      {parsed.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-[#614E59]">
                      Frente Actual (opcional)
                    </label>
                    <select
                      value={mapping.frenteActualCol}
                      onChange={(e) =>
                        setMapping((prev) =>
                          prev ? { ...prev, frenteActualCol: e.target.value } : prev
                        )
                      }
                      className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-xs sm:text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
                    >
                      <option value="">— No incluido —</option>
                      {parsed.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <label className="flex items-start gap-2.5 text-sm text-[#361128] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateVotesFromFile}
                      onChange={(e) => setUpdateVotesFromFile(e.target.checked)}
                      className="w-4 h-4 accent-[#7A1B3C] mt-0.5 shrink-0"
                    />
                    <span>
                      Opcional: copiar columna de voto de este archivo al Padrón de Votos Políticos
                      (recomendamos mantener desmarcado y subir la nómina en su propia pestaña)
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-sm text-[#7A1B3C] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceExisting}
                      onChange={(e) => setReplaceExisting(e.target.checked)}
                      className="w-4 h-4 accent-[#7A1B3C] mt-0.5 shrink-0"
                    />
                    <span>
                      Reemplazar todo el Padrón Nacional anterior (no borra el Padrón de Votos
                      Políticos)
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 py-4 border-y border-[#E5D9DF]">
                <div>
                  <p className="text-xs text-[#614E59]">Filas leídas</p>
                  <p className="font-mono text-xl font-semibold text-[#1D0E18] tabular-nums">
                    {padronStats.total}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">Nuevos</p>
                  <p className="font-mono text-xl font-semibold text-[#166534] tabular-nums">
                    {padronStats.nuevos}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">Actualizaciones</p>
                  <p className="font-mono text-xl font-semibold text-[#4C1736] tabular-nums">
                    {padronStats.actualizados}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">RUT con alerta</p>
                  <p className="font-mono text-xl font-semibold text-[#B45309] tabular-nums">
                    {padronStats.rutAlertas}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">Duplicados</p>
                  <p className="font-mono text-xl font-semibold text-[#614E59] tabular-nums">
                    {padronStats.duplicates}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">Sin nombre</p>
                  <p className="font-mono text-xl font-semibold text-[#7A1B3C] tabular-nums">
                    {padronStats.errors}
                  </p>
                </div>
              </div>

              {padronStats.rutAlertas > 0 && (
                <div className="text-xs sm:text-sm text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-4 py-3">
                  Los <strong>{padronStats.rutAlertas}</strong> registros con RUT no verificable{' '}
                  <strong>sí se subirán</strong> al padrón y mostrarán una alerta cuando esas
                  personas consulten su ficha para que puedan corregirlo.
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5D9DF] text-[#614E59]">
                      <th className="py-2 pr-4 font-medium">Fila</th>
                      <th className="py-2 pr-4 font-medium">RUT</th>
                      <th className="py-2 pr-4 font-medium">Nombre</th>
                      <th className="py-2 pr-4 font-medium">Fecha Nac.</th>
                      <th className="py-2 pr-4 font-medium">Región</th>
                      <th className="py-2 pr-4 font-medium">Casa de Estudios</th>
                      <th className="py-2 pr-4 font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E7EC]">
                    {padronPreview.slice(0, 12).map((row) => (
                      <tr key={row.rowNumber} className="hover:bg-[#FAF7F9]">
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#614E59]">
                          {row.rowNumber}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums whitespace-nowrap">
                          {row.fields.rut || '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-[#1D0E18]">
                          {row.fields.nombre || '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#614E59] whitespace-nowrap">
                          {formatBirthDateCL(row.fields.fechaNacimiento)}
                        </td>
                        <td className="py-2.5 pr-4 text-[#614E59]">{row.fields.region || '—'}</td>
                        <td className="py-2.5 pr-4 text-[#614E59]">
                          {row.fields.casaEstudios || '—'}
                        </td>
                        <td className="py-2.5 pr-4 whitespace-nowrap font-medium">
                          {row.error ? (
                            <span className="text-[#7A1B3C]">{row.error} (omitida)</span>
                          ) : row.isDuplicateInFile ? (
                            <span className="text-[#614E59]">Duplicado en archivo</span>
                          ) : !row.rutVerificado ? (
                            <span className="text-[#B45309]">
                              Se subirá con alerta: {row.rutAlerta}
                            </span>
                          ) : !replaceExisting && existingRutKeys.has(row.rutKey) ? (
                            <span className="text-[#4C1736]">Actualizará</span>
                          ) : (
                            <span className="text-[#166534]">Nuevo</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {padronPreview.length > 12 && (
                  <p className="text-xs text-[#614E59] mt-2">
                    Mostrando las primeras 12 de {padronPreview.length} filas.
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={importing || padronStats.valid === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-[#7A1B3C] text-white text-sm font-semibold hover:bg-[#5E142E] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {importing
                    ? 'Importando registros…'
                    : padronStats.rutAlertas > 0
                      ? `Importar ${padronStats.valid} registros (${padronStats.rutAlertas} con alerta RUT)`
                      : `Importar ${padronStats.valid} registros`}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-4">
                <label className="flex items-center gap-2.5 text-sm text-[#361128] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={splitVoteName}
                    onChange={(e) => setSplitVoteName(e.target.checked)}
                    className="w-4 h-4 accent-[#7A1B3C]"
                  />
                  El archivo separa Apellido Paterno, Materno y Nombres en columnas distintas
                </label>

                {splitVoteName ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        label: 'Primer Apellido',
                        value: voteApPaternoCol,
                        setter: setVoteApPaternoCol,
                      },
                      {
                        label: 'Segundo Apellido',
                        value: voteApMaternoCol,
                        setter: setVoteApMaternoCol,
                      },
                      {
                        label: 'Primer Nombre',
                        value: votePrimerNombreCol,
                        setter: setVotePrimerNombreCol,
                      },
                    ].map((colDef) => (
                      <div key={colDef.label} className="flex flex-col gap-1">
                        <label className="text-xs font-medium text-[#614E59]">{colDef.label}</label>
                        <select
                          value={colDef.value}
                          onChange={(e) => colDef.setter(e.target.value)}
                          className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-sm text-[#1D0E18]"
                        >
                          <option value="">— Sin mapear —</option>
                          {parsed.headers.map((header) => (
                            <option key={header} value={header}>
                              {header}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-medium text-[#614E59]">
                          Columna Nombre Completo en tu Excel *
                        </label>
                        <select
                          value={voteNombreCol}
                          onChange={(e) => setVoteNombreCol(e.target.value)}
                          className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-sm text-[#1D0E18]"
                        >
                          <option value="">— Selecciona —</option>
                          {parsed.headers.map((header) => (
                            <option key={header} value={header}>
                              {header}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-[#614E59]">
                          Orden del nombre completo en ese archivo
                        </span>
                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3ECF0] border border-[#E5D9DF] self-start">
                          <button
                            type="button"
                            onClick={() => setVoteNameOrder('apellidos_nombres')}
                            className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              voteNameOrder === 'apellidos_nombres'
                                ? 'bg-white text-[#230B1A] shadow-xs'
                                : 'text-[#614E59] hover:text-[#230B1A]'
                            }`}
                          >
                            Apellidos primero
                          </button>
                          <button
                            type="button"
                            onClick={() => setVoteNameOrder('nombres_apellidos')}
                            className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              voteNameOrder === 'nombres_apellidos'
                                ? 'bg-white text-[#230B1A] shadow-xs'
                                : 'text-[#614E59] hover:text-[#230B1A]'
                            }`}
                          >
                            Nombres primero
                          </button>
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#614E59]">
                      La plataforma limpia automáticamente el nombre completo (tildes, eñes, comas,
                      segundos nombres y partículas como DE/DEL/LA) y guarda la clave exacta{' '}
                      <strong className="font-mono text-[#361128]">
                        PRIMER_APELLIDO SEGUNDO_APELLIDO PRIMER_NOMBRE
                      </strong>
                      .
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-[#614E59]">
                      Columna Estado / Voto FE (opcional)
                    </label>
                    <select
                      value={voteEstadoCol}
                      onChange={(e) => setVoteEstadoCol(e.target.value)}
                      className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-sm text-[#1D0E18]"
                    >
                      <option value="">— Sin mapear —</option>
                      {parsed.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-[#614E59]">
                      Columna Frente actual (opcional)
                    </label>
                    <select
                      value={voteFrenteCol}
                      onChange={(e) => setVoteFrenteCol(e.target.value)}
                      className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-sm text-[#1D0E18]"
                    >
                      <option value="">— Sin mapear —</option>
                      {parsed.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-[#614E59]">
                      Columna Región electoral (opcional)
                    </label>
                    <select
                      value={voteRegionCol}
                      onChange={(e) => setVoteRegionCol(e.target.value)}
                      className="min-h-[40px] px-3 rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-sm text-[#1D0E18]"
                    >
                      <option value="">— Sin mapear —</option>
                      {parsed.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-start gap-2.5 text-sm text-[#166534] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assumeAllFeWhenNoStatus}
                    onChange={(e) => setAssumeAllFeWhenNoStatus(e.target.checked)}
                    className="w-4 h-4 accent-[#166534] mt-0.5 shrink-0"
                  />
                  <span>
                    Si una fila no trae columna de Estado/Frente, registrarla como votante
                    confirmado en el Frente Estudiantil
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-sm text-[#7A1B3C] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="w-4 h-4 accent-[#7A1B3C] mt-0.5 shrink-0"
                  />
                  <span>Reemplazar toda la nómina de voto político anterior antes de importar</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-y border-[#E5D9DF]">
                <div>
                  <p className="text-xs text-[#614E59]">Válidos</p>
                  <p className="font-mono text-xl font-semibold text-[#1D0E18] tabular-nums">
                    {voteStats.valid}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">En FE</p>
                  <p className="font-mono text-xl font-semibold text-[#166534] tabular-nums">
                    {voteStats.enFe}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">Duplicados</p>
                  <p className="font-mono text-xl font-semibold text-[#B45309] tabular-nums">
                    {voteStats.duplicates}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#614E59]">Con error</p>
                  <p className="font-mono text-xl font-semibold text-[#7A1B3C] tabular-nums">
                    {voteStats.errors}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5D9DF] text-[#614E59]">
                      <th className="py-2 pr-4 font-medium">Nombre original (Excel)</th>
                      <th className="py-2 pr-4 font-medium">Clave limpia (búsqueda VP)</th>
                      <th className="py-2 pr-4 font-medium">Región</th>
                      <th className="py-2 pr-4 font-medium">Frente / Detalle</th>
                      <th className="py-2 pr-4 font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E7EC]">
                    {votePreview.slice(0, 12).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="py-2.5 pr-4 text-xs text-[#614E59]">
                          {row.rawNombre || '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#1D0E18]">
                          {row.nombreNormalizado || '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-[#614E59]">{row.region || '—'}</td>
                        <td className="py-2.5 pr-4 text-[#614E59]">{row.frenteActual || '—'}</td>
                        <td className="py-2.5 pr-4 font-medium whitespace-nowrap">
                          {row.error ? (
                            <span className="text-[#7A1B3C]">{row.error}</span>
                          ) : row.isDuplicateInFile ? (
                            <span className="text-[#B45309]">Duplicado</span>
                          ) : row.enFrenteEstudiantil ? (
                            <span className="text-[#166534]">Frente Estudiantil</span>
                          ) : (
                            <span className="text-[#7A1B3C]">Otro / Sin FE</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={importing || voteStats.valid === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-[#7A1B3C] text-white text-sm font-semibold hover:bg-[#5E142E] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {importing
                    ? 'Importando nómina…'
                    : `Importar ${voteStats.valid} registros de voto político`}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Import History */}
      <div className="bg-white border border-[#E5D9DF] rounded-2xl p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#1D0E18]">
          Historial de importaciones recientes
        </h3>
        {batches.length === 0 ? (
          <p className="text-sm text-[#614E59]">
            Aún no se registran importaciones de archivos en esta base de datos.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E5D9DF] text-[#614E59]">
                  <th className="py-2 pr-4 font-medium">Archivo</th>
                  <th className="py-2 pr-4 font-medium">Tipo</th>
                  <th className="py-2 pr-4 font-medium text-right">Nuevos</th>
                  <th className="py-2 pr-4 font-medium text-right">Actualizados</th>
                  <th className="py-2 pr-4 font-medium text-right">Duplicados</th>
                  <th className="py-2 font-medium">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E7EC]">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 font-medium text-[#1D0E18]">{b.archivo}</td>
                    <td className="py-2.5 pr-4 text-[#614E59] whitespace-nowrap">
                      {b.tipo === 'padron'
                        ? 'Padrón'
                        : b.tipo === 'voto_politico'
                          ? 'Voto político'
                          : 'Demostración'}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{b.nuevos}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                      {b.actualizados}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                      {b.duplicados}
                    </td>
                    <td className="py-2.5 text-[#614E59] whitespace-nowrap">
                      {formatDateCL(b.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
