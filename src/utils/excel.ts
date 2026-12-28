import * as XLSX from 'xlsx';
import {
  PADRON_FIELDS,
  type PadronFields,
  type VoteChangeRequest,
  VOTE_CHANGE_STATUS_LABELS,
  type VotoPoliticoEstado,
} from '../types/padron';
import { buildPadronDocumentKey, isValidRut } from './rut';
import {
  buildStrictVoteKey,
  formatDateCL,
  normalizeDateToISO,
  normalizeUpperNoAccents,
  sanitizeSpreadsheetCell,
  toStrictVoteLookupName,
} from './text';

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
  fileName: string;
}

export interface ColumnMapping {
  padron: Record<keyof PadronFields, string>;
  votoPoliticoCol: string;
  frenteActualCol: string;
}

export interface PadronImportPreviewRow {
  rowNumber: number;
  rutKey: string;
  rutValid: boolean;
  rutVerificado: boolean;
  rutAlerta: string;
  isDuplicateInFile: boolean;
  fields: PadronFields;
  nombreNormalizado: string;
  votoPoliticoEstado: VotoPoliticoEstado;
  votoPoliticoDetalle: string;
  error?: string;
}

export interface VotePreviewMapping {
  nombreCol: string;
  nameOrder: 'apellidos_nombres' | 'nombres_apellidos';
  splitNameCols?: {
    apellidoPaterno: string;
    apellidoMaterno: string;
    primerNombre: string;
  };
  frenteCol: string;
  estadoCol: string;
  regionCol?: string;
  assumeAllFeWhenNoStatus: boolean;
}

export interface VoteImportPreviewRow {
  rowNumber: number;
  rawNombre: string;
  nameKey: string;
  nombreNormalizado: string;
  enFrenteEstudiantil: boolean;
  frenteActual: string;
  region: string;
  isDuplicateInFile: boolean;
  error?: string;
}

function cellValueToString(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    // SheetJS con cellDates crea fechas locales/UTC; usamos fecha UTC ajustada para evitar corrimiento de día
    const year = cell.getFullYear();
    const month = String(cell.getMonth() + 1).padStart(2, '0');
    const day = String(cell.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  if (typeof cell === 'number') {
    return Number.isInteger(cell) ? String(cell) : String(cell);
  }
  return String(cell).trim();
}

function parseExcelDateCell(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  // Serial numérico de Excel (ej: 37390 = 2002-05-14)
  if (/^\d{4,6}(\.\d+)?$/.test(s)) {
    const num = Number(s);
    if (num >= 1000 && num <= 80000) {
      const parsed = XLSX.SSF.parse_date_code(num);
      if (parsed && parsed.y >= 1900 && parsed.y <= 2100) {
        return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      }
    }
  }
  return normalizeDateToISO(s);
}

/**
 * Lee un archivo Excel (.xlsx, .xls) o CSV (.csv) en el navegador usando SheetJS.
 */
export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('El archivo no contiene hojas de datos.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: true,
  });

  if (matrix.length < 2) {
    throw new Error('El archivo debe incluir una fila de encabezados y al menos una fila de datos.');
  }

  const headers = (matrix[0] ?? []).map((cell, idx) => {
    const clean = cellValueToString(cell);
    return clean || `Columna_${idx + 1}`;
  });

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i] ?? [];
    const obj: Record<string, string> = {};
    let hasData = false;
    headers.forEach((header, idx) => {
      const value = cellValueToString(rawRow[idx]);
      obj[header] = value;
      if (value) hasData = true;
    });
    if (hasData) {
      rows.push(obj);
    }
  }

  return { headers, rows, fileName: file.name };
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detecta automáticamente el mapeo de columnas para los 16 campos exactos del padrón
 * y columnas opcionales de voto político.
 */
export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));

  const padron = {} as Record<keyof PadronFields, string>;
  for (const field of PADRON_FIELDS) {
    const exactMatch = normalizedHeaders.find(
      (h) => h.norm === normalizeHeader(field.label) || field.aliases.includes(h.norm)
    );
    const partialMatch =
      exactMatch ??
      normalizedHeaders.find((h) =>
        field.aliases.some((alias) => h.norm.includes(alias) || alias.includes(h.norm))
      );
    padron[field.key] = partialMatch ? partialMatch.raw : '';
  }

  const votoMatch = normalizedHeaders.find(
    (h) =>
      h.norm.includes('voto politico') ||
      h.norm === 'voto' ||
      h.norm.includes('voto fe') ||
      h.norm.includes('en frente estudiantil')
  );
  const frenteMatch = normalizedHeaders.find(
    (h) =>
      h.norm === 'frente' ||
      h.norm.includes('frente actual') ||
      h.norm.includes('espacio politico')
  );

  return {
    padron,
    votoPoliticoCol: votoMatch?.raw ?? '',
    frenteActualCol: frenteMatch?.raw ?? '',
  };
}

export function interpretVoteStatus(rawStatus: string, rawFrente = ''): {
  estado: VotoPoliticoEstado;
  detalle: string;
} {
  const norm = normalizeUpperNoAccents(`${rawStatus} ${rawFrente}`);
  if (!norm) {
    return { estado: 'desconocido', detalle: 'Sin información de voto en archivo' };
  }
  if (
    norm.includes('FRENTE ESTUDIANTIL') ||
    norm.includes('ESTUDIANTIL') ||
    norm.includes('ESTUDIANTES') ||
    norm === 'FE' ||
    norm === 'F E' ||
    norm === 'SI' ||
    norm === 'S' ||
    norm === 'TRUE' ||
    norm === '1' ||
    norm === 'X' ||
    norm === 'CONFIRMADO' ||
    norm.startsWith('SI ') ||
    norm.includes(' VOTO FE') ||
    norm.includes('VOTA FE') ||
    norm.includes('MILITANTE FE')
  ) {
    return { estado: 'en_fe', detalle: 'Frente Estudiantil' };
  }
  if (
    norm === 'NO' ||
    norm === 'N' ||
    norm === 'FALSE' ||
    norm === '0' ||
    norm.includes('SIN REGISTRO') ||
    norm.includes('SIN VOTO') ||
    norm.includes('NINGUNO') ||
    norm.includes('NO REGISTRA')
  ) {
    return { estado: 'sin_registro', detalle: 'Sin registro en Frente Estudiantil' };
  }
  return {
    estado: 'otro_frente',
    detalle: (rawFrente || rawStatus).slice(0, 180),
  };
}

/**
 * Construye previsualización de filas para importar al Padrón Nacional.
 * NO descarta filas cuyo RUT no pueda verificarse: las conserva y marca con alerta.
 */
export function buildPadronPreview(
  rows: Record<string, string>[],
  mapping: ColumnMapping
): PadronImportPreviewRow[] {
  const seenRuts = new Set<string>();

  return rows.map((row, idx) => {
    const rowNumber = idx + 2;
    const fields = {} as PadronFields;
    for (const field of PADRON_FIELDS) {
      const col = mapping.padron[field.key];
      const raw = col ? (row[col] ?? '') : '';
      const cleaned =
        field.key === 'fechaNacimiento' ? parseExcelDateCell(raw) : raw.trim();
      fields[field.key] = cleaned.slice(0, field.maxLength);
    }

    const docKeyInfo = buildPadronDocumentKey(fields.rut, rowNumber);
    const rutKey = docKeyInfo.rutKey;
    const rutVerificado = docKeyInfo.rutVerificado;
    const rutAlerta = docKeyInfo.rutAlerta;
    fields.rut = docKeyInfo.displayRut;

    const isDuplicateInFile = rutKey.length > 0 && seenRuts.has(rutKey);
    if (rutKey) seenRuts.add(rutKey);

    const nombreNormalizado = normalizeUpperNoAccents(fields.nombre).slice(0, 160);
    const rawVote = mapping.votoPoliticoCol ? row[mapping.votoPoliticoCol] ?? '' : '';
    const rawFrente = mapping.frenteActualCol ? row[mapping.frenteActualCol] ?? '' : '';
    const voteParsed = interpretVoteStatus(rawVote, rawFrente);

    // Solo omitimos filas sin nombre (no es posible identificar a la persona).
    let error: string | undefined;
    if (nombreNormalizado.length < 2) error = 'Nombre faltante';

    return {
      rowNumber,
      rutKey,
      rutValid: rutVerificado && isValidRut(rutKey),
      rutVerificado,
      rutAlerta,
      isDuplicateInFile,
      fields,
      nombreNormalizado,
      votoPoliticoEstado: voteParsed.estado,
      votoPoliticoDetalle: voteParsed.detalle,
      error,
    };
  });
}

/**
 * Construye previsualización validada de filas para importar el Padrón de Voto Político.
 * Soporta columna única o columnas separadas (apellido paterno, materno, primer y segundo nombre).
 */
export function buildVotePreview(
  rows: Record<string, string>[],
  mapping: VotePreviewMapping
): VoteImportPreviewRow[] {
  const seenKeys = new Set<string>();

  const firstCoreToken = (raw: string): string => {
    const cleaned = toStrictVoteLookupName(raw, 'apellidos_nombres');
    return cleaned.split(' ').filter(Boolean)[0] ?? '';
  };

  return rows.map((row, idx) => {
    let rawNombre = '';
    let strictName = '';
    if (mapping.splitNameCols) {
      const { apellidoPaterno, apellidoMaterno, primerNombre } = mapping.splitNameCols;
      const rawPat = apellidoPaterno ? row[apellidoPaterno] ?? '' : '';
      const rawMat = apellidoMaterno ? row[apellidoMaterno] ?? '' : '';
      const rawNom = primerNombre ? row[primerNombre] ?? '' : '';
      rawNombre = [rawPat, rawMat, rawNom].map((s) => s.trim()).filter(Boolean).join(' ');
      const pat = firstCoreToken(rawPat);
      const mat = firstCoreToken(rawMat);
      const nom = firstCoreToken(rawNom);
      strictName = [pat, mat, nom].filter(Boolean).join(' ');
    } else {
      rawNombre = (mapping.nombreCol ? row[mapping.nombreCol] ?? '' : '').trim();
      strictName = toStrictVoteLookupName(rawNombre, mapping.nameOrder);
    }

    const nombreNormalizado = strictName.slice(0, 160);
    const nameKey = buildStrictVoteKey(strictName);
    const rawEstado = mapping.estadoCol ? row[mapping.estadoCol] ?? '' : '';
    const rawFrente = mapping.frenteCol ? row[mapping.frenteCol] ?? '' : '';
    const rawRegion = mapping.regionCol ? row[mapping.regionCol] ?? '' : '';
    const region = rawRegion.trim().slice(0, 120);
    const hasStatusData = Boolean(rawEstado.trim() || rawFrente.trim());

    let enFrenteEstudiantil: boolean;
    let frenteActual: string;

    if (!hasStatusData && mapping.assumeAllFeWhenNoStatus) {
      enFrenteEstudiantil = true;
      frenteActual = 'Frente Estudiantil';
    } else {
      const interpreted = interpretVoteStatus(rawEstado, rawFrente);
      enFrenteEstudiantil = interpreted.estado === 'en_fe';
      frenteActual = interpreted.detalle.slice(0, 160);
    }

    const isDuplicateInFile = nameKey.length > 0 && seenKeys.has(nameKey);
    if (nameKey) seenKeys.add(nameKey);

    let error: string | undefined;
    if (
      !nameKey ||
      nombreNormalizado.length < 2 ||
      nameKey.length > 160 ||
      !/^[A-Z0-9_]+$/.test(nameKey)
    ) {
      error = 'Requiere primer apellido, segundo apellido y primer nombre';
    }

    return {
      rowNumber: idx + 2,
      rawNombre,
      nameKey,
      nombreNormalizado,
      enFrenteEstudiantil,
      frenteActual,
      region,
      isDuplicateInFile,
      error,
    };
  });
}

/**
 * Exporta una lista de registros de cambio de voto político a XLSX o CSV seguro.
 */
export function exportVoteChangeRequests(
  records: VoteChangeRequest[],
  format: 'xlsx' | 'csv'
): void {
  const data = records.map((r) => ({
    RUT: sanitizeSpreadsheetCell(r.rutFormateado),
    'Nombre Completo': sanitizeSpreadsheetCell(r.nombreCompleto),
    'Nombre Normalizado': sanitizeSpreadsheetCell(r.nombreNormalizado),
    Mail: sanitizeSpreadsheetCell(r.mail),
    Región: sanitizeSpreadsheetCell(r.region),
    'Casa de Estudios': sanitizeSpreadsheetCell(r.casaEstudios),
    'En Padrón FE': r.enPadron ? 'Sí' : 'No',
    'Estado Previo Voto': sanitizeSpreadsheetCell(r.estadoPrevioVoto),
    'Certificado Confirmado': r.certificadoConfirmado ? 'Sí' : 'No',
    Estado: sanitizeSpreadsheetCell(VOTE_CHANGE_STATUS_LABELS[r.status] ?? r.status),
    'Nota Secretaría': sanitizeSpreadsheetCell(r.notaAdmin),
    'Revisado por': sanitizeSpreadsheetCell(r.reviewedBy),
    Fecha: sanitizeSpreadsheetCell(formatDateCL(r.createdAt)),
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Cambio Voto Politico');
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `cambio-voto-politico-${stamp}.csv`);
  } else {
    XLSX.writeFile(workbook, `cambio-voto-politico-${stamp}.xlsx`);
  }
}

/**
 * Descarga una plantilla Excel con las 16 columnas exactas del Padrón Nacional.
 */
export function downloadPadronTemplate(): void {
  const headers = [...PADRON_FIELDS.map((f) => f.label), 'Voto Político'];
  const exampleRow = [
    'Metropolitana de Santiago',
    'Camila Sofía Muñoz Vera',
    'ella',
    'Universidad Estatal',
    'Universidad de Chile',
    'Sociología',
    '2022',
    'Delegada de Base',
    'Ninguno',
    '20.456.789-1',
    'camila.munoz@ejemplo.cl',
    '+56 9 8412 3301',
    '2002-05-14',
    'Ñuñoa',
    'Ñuñoa',
    'Marcela Vera (madre) +56 9 7112 9004',
    'Frente Estudiantil',
  ];

  const sheet = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Padron Nacional FE');
  XLSX.writeFile(workbook, 'plantilla-padron-frente-estudiantil.xlsx');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
