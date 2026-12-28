export const FE_EMAIL = 'fe@frenteampliochile.cl';
export const INCORPORACION_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLScFApVeM4dIp8ckBfLIMb-1wrjmufA57bWljPQ_AJniewUuPg/viewform?usp=dialog';

/**
 * Convierte cualquier texto a MAYÚSCULAS, sin tildes/diacríticos y con espacios colapsados.
 */
export function normalizeUpperNoAccents(raw: string): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/**
 * Genera la llave determinista para Firestore (`^[A-Z0-9_]+$`) respetando el orden literal.
 */
export function buildNameKey(raw: string): string {
  const normalized = normalizeUpperNoAccents(raw);
  return normalized.replace(/\s+/g, '_').slice(0, 160);
}

/**
 * Convierte "Nombres Apellidos" a formato de nómina de voto político:
 * "APELLIDO_PATERNO APELLIDO_MATERNO PRIMER_NOMBRE SEGUNDO_NOMBRE".
 */
export function toApellidosNombres(raw: string): string {
  const normalized = normalizeUpperNoAccents(raw);
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length < 3) return normalized;
  const apellidos = tokens.slice(-2);
  const nombres = tokens.slice(0, -2);
  return [...apellidos, ...nombres].join(' ');
}

/**
 * Convierte "APELLIDO_PATERNO APELLIDO_MATERNO NOMBRES" a "NOMBRES APELLIDOS".
 */
function fromApellidosNombres(raw: string): string {
  const normalized = normalizeUpperNoAccents(raw);
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length < 3) return normalized;
  const apellidos = tokens.slice(0, 2);
  const nombres = tokens.slice(2);
  return [...nombres, ...apellidos].join(' ');
}

/**
 * Llave canónica independiente del orden de palabras (ordena tokens alfabéticamente).
 * Así "CAMILA SOFIA MUNOZ VERA" y "MUNOZ VERA CAMILA SOFIA" producen exactamente la misma llave.
 */
export function buildCanonicalNameKey(raw: string): string {
  const normalized = normalizeUpperNoAccents(raw);
  const tokens = normalized.split(' ').filter(Boolean).sort();
  return tokens.join('_').slice(0, 160);
}

/**
 * Lista deduplicada de llaves exactas para búsqueda instantánea compatible con:
 * - llaves canónicas (orden alfabético de tokens)
 * - formato APELLIDO_PATERNO APELLIDO_MATERNO NOMBRES
 * - formato NOMBRES APELLIDO_PATERNO APELLIDO_MATERNO
 * - orden literal ingresado
 */
export function buildNameLookupKeys(raw: string): string[] {
  const candidates = [
    buildCanonicalNameKey(raw),
    buildNameKey(toApellidosNombres(raw)),
    buildNameKey(raw),
    buildNameKey(fromApellidosNombres(raw)),
  ];
  return Array.from(new Set(candidates.filter((k) => k.length >= 2)));
}

const NAME_CONNECTOR_PARTICLES = new Set([
  'DE',
  'DEL',
  'LA',
  'LAS',
  'LOS',
  'DA',
  'DAS',
  'DO',
  'DOS',
  'SAN',
  'SANTA',
  'VON',
  'VAN',
  'MC',
  'MAC',
  'Y',
]);

function cleanRawNameSegment(raw: string): string[] {
  const cleaned = String(raw ?? '')
    .replace(/['’`´]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  if (!cleaned) return [];
  return cleaned.split(' ').filter(Boolean);
}

function stripParticlesIfPossible(tokens: string[], minLength: number): string[] {
  const filtered = tokens.filter((t) => !NAME_CONNECTOR_PARTICLES.has(t));
  return filtered.length >= minLength ? filtered : tokens;
}

/**
 * Limpia un nombre completo (tildes, eñes, minúsculas, comas, espacios extra, segundos nombres
 * y partículas compuestas como DE/DEL/LA/LOS) y lo deja estrictamente en el formato:
 * "PRIMER_APELLIDO SEGUNDO_APELLIDO PRIMER_NOMBRE" (en mayúsculas y sin tildes).
 */
export function toStrictVoteLookupName(
  raw: string,
  order: 'nombres_apellidos' | 'apellidos_nombres' = 'apellidos_nombres'
): string {
  const source = String(raw ?? '').trim();
  if (!source) return '';

  // Caso con coma: "APELLIDOS, NOMBRES" (siempre inequívoco)
  if (source.includes(',')) {
    const [leftRaw, ...restParts] = source.split(',');
    const rightRaw = restParts.join(' ');
    const surnameTokens = stripParticlesIfPossible(cleanRawNameSegment(leftRaw), 2);
    const nameTokens = stripParticlesIfPossible(cleanRawNameSegment(rightRaw), 1);
    if (surnameTokens.length >= 2 && nameTokens.length >= 1) {
      return [surnameTokens[0], surnameTokens[1], nameTokens[0]].join(' ');
    }
  }

  const rawTokens = cleanRawNameSegment(source);
  if (rawTokens.length < 3) return rawTokens.join(' ');
  const tokens = stripParticlesIfPossible(rawTokens, 3);

  if (order === 'apellidos_nombres') {
    return tokens.slice(0, 3).join(' ');
  }
  const apellidoPaterno = tokens[tokens.length - 2];
  const apellidoMaterno = tokens[tokens.length - 1];
  const primerNombre = tokens[0];
  return [apellidoPaterno, apellidoMaterno, primerNombre].join(' ');
}

/**
 * Construye la llave estricta de búsqueda de voto político:
 * exige exactamente 3 palabras (PRIMER_APELLIDO_SEGUNDO_APELLIDO_PRIMER_NOMBRE).
 */
export function buildStrictVoteKey(raw: string): string {
  const tokens = normalizeUpperNoAccents(raw).split(' ').filter(Boolean);
  if (tokens.length !== 3) return '';
  return tokens.join('_').slice(0, 160);
}

/**
 * Enmascara correo electrónico para cuidar la privacidad por defecto en pantalla.
 */
export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '—';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0] ?? '*'}*@${domain}`;
  return `${user.slice(0, 2)}${'•'.repeat(Math.min(5, user.length - 2))}@${domain}`;
}

/**
 * Enmascara teléfono dejando visibles solo los últimos 4 dígitos.
 */
export function maskPhone(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed) return '—';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length <= 4) return '••••';
  return `•••• ${digits.slice(-4)}`;
}

/**
 * Enmascara fecha de nacimiento mostrando solo el año si está disponible.
 */
export function maskDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '—';
  const yearMatch = trimmed.match(/(19|20)\d{2}/);
  return yearMatch ? `••/••/${yearMatch[0]}` : '••/••/••••';
}

/**
 * Enmascara contacto de emergencia mostrando solo nombre parcial.
 */
export function maskEmergencyContact(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '—';
  const firstWord = trimmed.split(/\s+/)[0] ?? '';
  return `${firstWord.slice(0, 3)}••• (dato protegido)`;
}

/**
 * Construye asunto y cuerpo listos para copiar o abrir en el cliente de correo
 * para solicitar el cambio de voto político hacia el Frente Estudiantil.
 */
export function buildVoteChangeEmailTemplate(params: {
  nombre: string;
  rut: string;
  casaEstudios?: string;
  region?: string;
  mail?: string;
  estadoPrevio?: string;
}): { to: string; subject: string; body: string; mailtoUrl: string } {
  const nombreClean = params.nombre.trim() || '[Tu nombre completo]';
  const nombreNorm = normalizeUpperNoAccents(params.nombre) || '[NOMBRE COMPLETO SIN TILDES]';
  const rutClean = params.rut.trim() || '[Tu RUT]';
  const casa = params.casaEstudios?.trim() || '[Indicar casa de estudios]';
  const region = params.region?.trim() || '[Indicar región]';
  const estado = params.estadoPrevio?.trim() || 'No figura en Frente Estudiantil';

  const subject = `Solicitud cambio de voto político — ${nombreNorm} (${rutClean})`;
  const body = [
    'Estimada Secretaría General del Frente Estudiantil,',
    '',
    'Por medio del presente correo solicito el cambio de mi voto político hacia el Frente Estudiantil.',
    '',
    'Mis datos de identificación son:',
    `- Nombre completo: ${nombreClean}`,
    `- Nombre (mayúsculas sin tildes): ${nombreNorm}`,
    `- RUT: ${rutClean}`,
    `- Región: ${region}`,
    `- Casa de estudios: ${casa}`,
    params.mail ? `- Correo de contacto: ${params.mail}` : null,
    `- Estado verificado previamente: ${estado}`,
    '',
    'Adjunto a este correo mi CERTIFICADO DE MILITANCIA YA CONFIRMADO (descargado luego de la confirmación de afiliación).',
    '',
    'Quedo atento/a a la confirmación de actualización en el padrón.',
    '',
    'Saludos fraternos,',
    nombreClean,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const mailtoUrl = `mailto:${FE_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to: FE_EMAIL, subject, body, mailtoUrl };
}

/**
 * Construye plantilla de correo para regularización de RUT no encontrado en el padrón.
 */
export function buildRegularizationEmailTemplate(params: {
  rut: string;
  nombre?: string;
  mail?: string;
  casaEstudios?: string;
}): { to: string; subject: string; body: string; mailtoUrl: string } {
  const subject = `Regularización Padrón Nacional FE — RUT ${params.rut}`;
  const body = [
    'Estimada Secretaría General del Frente Estudiantil,',
    '',
    'Al consultar mi RUT en la plataforma del Padrón Nacional del Frente Estudiantil, no figuro en el registro actual.',
    '',
    'Solicito orientación para regularizar mi incorporación:',
    `- RUT: ${params.rut}`,
    `- Nombre completo: ${params.nombre?.trim() || '[Indicar nombre completo]'}`,
    `- Casa de estudios: ${params.casaEstudios?.trim() || '[Indicar casa de estudios]'}`,
    `- Correo de contacto: ${params.mail?.trim() || '[Indicar correo]'}`,
    '',
    'Saludos fraternos,',
    params.nombre?.trim() || '[Tu nombre]',
  ].join('\n');

  const mailtoUrl = `mailto:${FE_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to: FE_EMAIL, subject, body, mailtoUrl };
}

/**
 * Mitiga inyección de fórmulas al exportar celdas a CSV/Excel.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Normaliza fechas (ISO YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY o M/D/YY de Excel) a formato ISO YYYY-MM-DD.
 * Evita desfaces de zona horaria.
 */
export function normalizeDateToISO(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';

  // Ya está en ISO YYYY-MM-DD (o con hora ISO)
  const isoMatch = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Formato chileno DD/MM/YYYY, DD-MM-YYYY o DD.MM.YYYY (o año de 2 dígitos)
  const dmyMatch = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (dmyMatch) {
    const a = Number(dmyMatch[1]);
    const b = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (dmyMatch[3].length === 2) {
      const currentTwoDigits = new Date().getFullYear() % 100;
      year = year <= currentTwoDigits ? 2000 + year : 1900 + year;
    }
    let day = a;
    let month = b;
    // Si el segundo número > 12, el archivo venía en formato MM/DD/YYYY
    if (b > 12 && a <= 12) {
      month = a;
      day = b;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return s;
}

/**
 * Formatea una fecha de nacimiento en formato chileno DD/MM/YYYY sin desfaces horarios.
 */
export function formatBirthDateCL(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '—';
  const iso = normalizeDateToISO(s);
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return s;
}

/**
 * Formatea una fecha Timestamp o Date de forma legible en español chileno.
 */
export function formatDateCL(value?: { toDate?: () => Date } | Date | null): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
