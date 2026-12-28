import type { Timestamp } from 'firebase/firestore';

export type VotoPoliticoEstado = 'en_fe' | 'otro_frente' | 'sin_registro' | 'desconocido';

export type CorrectionStatus = 'pendiente' | 'aprobada' | 'rechazada' | 'resuelta';

export type VoteChangeStatus = 'iniciado' | 'en_revision' | 'confirmado' | 'archivado';

export interface PadronFields {
  region: string;
  nombre: string;
  pronombres: string;
  tipoInstitucion: string;
  casaEstudios: string;
  carreraNivel: string;
  generacion: string;
  cargoInterno: string;
  cargoExterno: string;
  rut: string;
  mail: string;
  telefonoContacto: string;
  fechaNacimiento: string;
  comunaResidencia: string;
  comunaElectoral: string;
  contactoEmergencia: string;
}

export interface PadronMember extends PadronFields {
  rutKey: string;
  nombreNormalizado: string;
  votoPoliticoEstado: VotoPoliticoEstado;
  votoPoliticoDetalle: string;
  rutVerificado?: boolean;
  rutAlerta?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PoliticalVoteRecord {
  nameKey: string;
  nombreNormalizado: string;
  enFrenteEstudiantil: boolean;
  frenteActual: string;
  region?: string;
  fuente: string;
  updatedAt?: Timestamp;
}

export interface FieldChangeDiff {
  label: string;
  oldValue: string;
  newValue: string;
}

export interface CorrectionRequest {
  id: string;
  rutKey: string;
  rutFormateado: string;
  nombreReferencia: string;
  mailContacto: string;
  tipo: 'correccion' | 'incorporacion';
  status: CorrectionStatus;
  comentario: string;
  notaAdmin: string;
  reviewedBy: string;
  changesCount: number;
  changes: Record<string, FieldChangeDiff>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VoteChangeRequest {
  id: string;
  rutKey: string;
  rutFormateado: string;
  nombreCompleto: string;
  nombreNormalizado: string;
  mail: string;
  casaEstudios: string;
  region: string;
  enPadron: boolean;
  estadoPrevioVoto: string;
  certificadoConfirmado: boolean;
  status: VoteChangeStatus;
  notaAdmin: string;
  reviewedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ImportBatch {
  id: string;
  tipo: 'padron' | 'voto_politico' | 'demo_seed';
  archivo: string;
  procesados: number;
  nuevos: number;
  actualizados: number;
  duplicados: number;
  importadoPor: string;
  createdAt?: Timestamp;
}

export interface AdminUser {
  uid: string;
  email: string;
  nombre: string;
  createdAt?: Timestamp;
}

export interface FieldMeta {
  key: keyof PadronFields;
  label: string;
  editable: boolean;
  sensitive: boolean;
  maxLength: number;
  placeholder: string;
  group: 'identidad' | 'estudios' | 'militancia' | 'contacto';
  aliases: string[];
}

export const PADRON_FIELDS: FieldMeta[] = [
  {
    key: 'region',
    label: 'Región',
    editable: true,
    sensitive: false,
    maxLength: 120,
    placeholder: 'Ej. Metropolitana de Santiago',
    group: 'contacto',
    aliases: ['region', 'región'],
  },
  {
    key: 'nombre',
    label: 'Nombre',
    editable: true,
    sensitive: false,
    maxLength: 160,
    placeholder: 'Nombre y apellidos',
    group: 'identidad',
    aliases: ['nombre', 'nombre completo', 'nombres', 'nombres y apellidos'],
  },
  {
    key: 'pronombres',
    label: 'Pronombres',
    editable: true,
    sensitive: false,
    maxLength: 60,
    placeholder: 'Ej. ella, él, elle',
    group: 'identidad',
    aliases: ['pronombres', 'pronombre'],
  },
  {
    key: 'tipoInstitucion',
    label: 'Tipo de Institución',
    editable: true,
    sensitive: false,
    maxLength: 120,
    placeholder: 'Universidad, IP, CFT o Liceo',
    group: 'estudios',
    aliases: ['tipo de institucion', 'tipo institucion', 'tipo de institución', 'institucion tipo'],
  },
  {
    key: 'casaEstudios',
    label: 'Casa de Estudios',
    editable: true,
    sensitive: false,
    maxLength: 180,
    placeholder: 'Ej. Universidad de Chile',
    group: 'estudios',
    aliases: ['casa de estudios', 'institucion', 'universidad', 'establecimiento'],
  },
  {
    key: 'carreraNivel',
    label: 'Carrera o Nivel',
    editable: true,
    sensitive: false,
    maxLength: 180,
    placeholder: 'Ej. Sociología / 4° Medio',
    group: 'estudios',
    aliases: ['carrera o nivel', 'carrera', 'nivel', 'curso'],
  },
  {
    key: 'generacion',
    label: 'Generación',
    editable: true,
    sensitive: false,
    maxLength: 40,
    placeholder: 'Ej. 2023',
    group: 'estudios',
    aliases: ['generacion', 'generación', 'anio ingreso', 'cohorte', 'anio de egreso', 'año de egreso', 'egreso'],
  },
  {
    key: 'cargoInterno',
    label: 'Cargo Interno',
    editable: true,
    sensitive: false,
    maxLength: 160,
    placeholder: 'Ej. Encargada de Organización',
    group: 'militancia',
    aliases: ['cargo interno', 'rol interno', 'militancia cargo'],
  },
  {
    key: 'cargoExterno',
    label: 'Cargo Externo',
    editable: true,
    sensitive: false,
    maxLength: 160,
    placeholder: 'Ej. Vocalía Federación / Ninguno',
    group: 'militancia',
    aliases: ['cargo externo', 'representacion', 'federacion', 'centro de estudiantes'],
  },
  {
    key: 'rut',
    label: 'RUT',
    editable: false,
    sensitive: false,
    maxLength: 16,
    placeholder: '12.345.678-K',
    group: 'identidad',
    aliases: ['rut', 'run', 'cedula'],
  },
  {
    key: 'mail',
    label: 'Mail',
    editable: true,
    sensitive: true,
    maxLength: 160,
    placeholder: 'nombre@correo.cl',
    group: 'contacto',
    aliases: ['mail', 'email', 'correo', 'correo electronico', 'e-mail'],
  },
  {
    key: 'telefonoContacto',
    label: 'Teléfono de Contacto',
    editable: true,
    sensitive: true,
    maxLength: 60,
    placeholder: '+56 9 1234 5678',
    group: 'contacto',
    aliases: ['telefono de contacto', 'telefono', 'celular', 'whatsapp', 'fono'],
  },
  {
    key: 'fechaNacimiento',
    label: 'Fecha de Nacimiento',
    editable: true,
    sensitive: true,
    maxLength: 40,
    placeholder: 'AAAA-MM-DD',
    group: 'identidad',
    aliases: ['fecha de nacimiento', 'fecha nacimiento', 'nacimiento', 'fnac'],
  },
  {
    key: 'comunaResidencia',
    label: 'Comuna de Residencia',
    editable: true,
    sensitive: false,
    maxLength: 120,
    placeholder: 'Ej. Ñuñoa',
    group: 'contacto',
    aliases: ['comuna de residencia', 'comuna residencia', 'residencia'],
  },
  {
    key: 'comunaElectoral',
    label: 'Comuna Electoral',
    editable: true,
    sensitive: false,
    maxLength: 120,
    placeholder: 'Ej. Santiago',
    group: 'contacto',
    aliases: ['comuna electoral', 'comuna votacion', 'domicilio electoral'],
  },
  {
    key: 'contactoEmergencia',
    label: 'Contacto de Emergencia',
    editable: true,
    sensitive: true,
    maxLength: 220,
    placeholder: 'Nombre, vínculo y teléfono',
    group: 'contacto',
    aliases: ['contacto de emergencia', 'emergencia', 'contacto emergencia'],
  },
];

export const REGIONES_CHILE = [
  'Arica y Parinacota',
  'Tarapacá',
  'Antofagasta',
  'Atacama',
  'Coquimbo',
  'Valparaíso',
  'Metropolitana de Santiago',
  'O’Higgins',
  'Maule',
  'Ñuble',
  'Biobío',
  'La Araucanía',
  'Los Ríos',
  'Los Lagos',
  'Aysén',
  'Magallanes y de la Antártica Chilena',
];

export const TIPOS_INSTITUCION = [
  'Universidad Estatal',
  'Universidad Privada Tradicional (CRUCH)',
  'Universidad Privada',
  'Instituto Profesional (IP)',
  'Centro de Formación Técnica (CFT)',
  'Enseñanza Media / Liceo',
];

export const VOTO_ESTADO_LABELS: Record<VotoPoliticoEstado, string> = {
  en_fe: 'Confirmado en Frente Estudiantil',
  otro_frente: 'Registrado en otro frente',
  sin_registro: 'Sin registro en Frente Estudiantil',
  desconocido: 'Por verificar',
};

export const CORRECTION_STATUS_LABELS: Record<CorrectionStatus, string> = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada y aplicada',
  rechazada: 'Rechazada',
  resuelta: 'Resuelta',
};

export const VOTE_CHANGE_STATUS_LABELS: Record<VoteChangeStatus, string> = {
  iniciado: 'Iniciado por militante',
  en_revision: 'En revisión',
  confirmado: 'Confirmado en FE',
  archivado: 'Archivado',
};

export function isSecundarioInstitution(tipoInstitucion?: string): boolean {
  const normalized = (tipoInstitucion ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!normalized) return false;
  return (
    normalized.includes('secundari') ||
    normalized.includes('ensenanza media') ||
    normalized.includes('educacion media') ||
    normalized.includes('liceo') ||
    normalized.includes('colegio') ||
    normalized.includes('escolar')
  );
}

export function getPadronFieldLabel(field: FieldMeta, tipoInstitucion?: string): string {
  if (isSecundarioInstitution(tipoInstitucion)) {
    if (field.key === 'carreraNivel') return 'Nivel';
    if (field.key === 'generacion') return 'Año de egreso';
  }
  return field.label;
}

export function getPadronFieldPlaceholder(field: FieldMeta, tipoInstitucion?: string): string {
  if (isSecundarioInstitution(tipoInstitucion)) {
    if (field.key === 'carreraNivel') return 'Ej. 4° Medio';
    if (field.key === 'generacion') return 'Ej. 2026';
  }
  return field.placeholder;
}
