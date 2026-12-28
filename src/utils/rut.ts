/**
 * Normaliza un RUT chileno removiendo puntos, guiones y espacios,
 * dejando solo dígitos y la letra K en mayúscula.
 */
export function normalizeRutKey(raw: string): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^0-9K]/g, '')
    .slice(0, 10);
}

/**
 * Calcula el dígito verificador de un cuerpo numérico de RUT (módulo 11).
 */
export function computeRutDv(bodyDigits: string): string {
  let sum = 0;
  let multiplier = 2;
  for (let i = bodyDigits.length - 1; i >= 0; i--) {
    sum += Number(bodyDigits[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const remainder = 11 - (sum % 11);
  if (remainder === 11) return '0';
  if (remainder === 10) return 'K';
  return String(remainder);
}

/**
 * Valida un RUT chileno con o sin puntos/guion.
 */
export function isValidRut(raw: string): boolean {
  const key = normalizeRutKey(raw);
  if (!/^[0-9]{6,9}[0-9K]$/.test(key)) return false;
  const body = key.slice(0, -1);
  const dv = key.slice(-1);
  if (/^0+$/.test(body)) return false;
  return computeRutDv(body) === dv;
}

/**
 * Formatea un RUT normalizado al estándar chileno XX.XXX.XXX-Y.
 */
export function formatRut(raw: string): string {
  const key = normalizeRutKey(raw);
  if (key.length < 2) return key;
  const body = key.slice(0, -1);
  const dv = key.slice(-1);
  const withDots = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${withDots}-${dv}`;
}

/**
 * Formatea progresivamente mientras la persona escribe en un campo móvil/desktop.
 */
export function formatRutInput(raw: string): string {
  const key = normalizeRutKey(raw);
  if (key.length <= 1) return key;
  const body = key.slice(0, -1);
  const dv = key.slice(-1);
  const withDots = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${withDots}-${dv}`;
}

/**
 * Normaliza un RUT para búsqueda exacta tolerando registros con DV incorrecto o formato irregular.
 */
export function normalizeQueryRutKey(raw: string): string {
  const trimmed = String(raw ?? '').trim().toUpperCase();
  if (!trimmed) return '';
  if (trimmed.startsWith('SINRUT_')) {
    return trimmed.replace(/[^0-9A-Z_]/g, '').slice(0, 40);
  }
  const rutKey = normalizeRutKey(trimmed);
  if (rutKey.length >= 4) return rutKey;
  return trimmed.replace(/[^0-9A-Z]/g, '').slice(0, 40);
}

/**
 * Construye una llave segura para Firestore sin descartar filas con RUT no verificable.
 * Devuelve si el RUT pasó validación módulo 11 y el detalle de alerta en caso contrario.
 */
export function buildPadronDocumentKey(
  rawRut: string,
  rowNumber: number
): {
  rutKey: string;
  displayRut: string;
  rutVerificado: boolean;
  rutAlerta: string;
} {
  const rawTrim = String(rawRut ?? '').trim();
  const rutKey = normalizeRutKey(rawTrim);

  if (rutKey && isValidRut(rutKey)) {
    return {
      rutKey,
      displayRut: formatRut(rutKey),
      rutVerificado: true,
      rutAlerta: '',
    };
  }

  if (/^[0-9]{6,9}[0-9K]$/.test(rutKey)) {
    return {
      rutKey,
      displayRut: formatRut(rutKey),
      rutVerificado: false,
      rutAlerta: 'Dígito verificador no coincide',
    };
  }

  if (rutKey.length >= 4) {
    return {
      rutKey: rutKey.slice(0, 40),
      displayRut: (rawTrim || rutKey).slice(0, 32),
      rutVerificado: false,
      rutAlerta: 'Formato de RUT incompleto o por verificar',
    };
  }

  const alphaNum = rawTrim
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');

  if (alphaNum.length >= 4) {
    return {
      rutKey: alphaNum.slice(0, 40),
      displayRut: rawTrim.slice(0, 32),
      rutVerificado: false,
      rutAlerta: 'Formato de RUT no verificable',
    };
  }

  return {
    rutKey: `SINRUT_${String(rowNumber).padStart(5, '0')}`,
    displayRut: rawTrim.slice(0, 32) || 'Sin RUT',
    rutVerificado: false,
    rutAlerta: rawTrim ? 'RUT demasiado corto o incompleto' : 'RUT vacío en archivo',
  };
}
