import { computeRutDv, formatRut, normalizeRutKey } from '../utils/rut';
import {
  buildStrictVoteKey,
  normalizeUpperNoAccents,
  toStrictVoteLookupName,
} from '../utils/text';
import type { PadronFields, VotoPoliticoEstado } from '../types/padron';

function makeValidRut(body: string): { rut: string; rutKey: string } {
  const dv = computeRutDv(body);
  const rutKey = normalizeRutKey(`${body}${dv}`);
  return { rut: formatRut(rutKey), rutKey };
}

export interface DemoSeedMember extends PadronFields {
  rutKey: string;
  nombreNormalizado: string;
  votoPoliticoEstado: VotoPoliticoEstado;
  votoPoliticoDetalle: string;
}

export interface DemoSeedVote {
  nameKey: string;
  nombreNormalizado: string;
  enFrenteEstudiantil: boolean;
  frenteActual: string;
  region?: string;
  fuente: string;
}

interface RawDemoMember {
  rutBody: string;
  region: string;
  nombre: string;
  pronombres: string;
  tipoInstitucion: string;
  casaEstudios: string;
  carreraNivel: string;
  generacion: string;
  cargoInterno: string;
  cargoExterno: string;
  mail: string;
  telefonoContacto: string;
  fechaNacimiento: string;
  comunaResidencia: string;
  comunaElectoral: string;
  contactoEmergencia: string;
  votoPoliticoEstado: VotoPoliticoEstado;
  votoPoliticoDetalle: string;
}

const RAW_DEMO_MEMBERS: RawDemoMember[] = [
  {
    rutBody: '20456789',
    region: 'Metropolitana de Santiago',
    nombre: 'Camila Sofía Muñoz Vera',
    pronombres: 'ella',
    tipoInstitucion: 'Universidad Estatal',
    casaEstudios: 'Universidad de Chile',
    carreraNivel: 'Sociología',
    generacion: '2022',
    cargoInterno: 'Encargada de Organización RM',
    cargoExterno: 'Consejera de Facultad',
    mail: 'camila.munoz@ejemplo.cl',
    telefonoContacto: '+56 9 8412 3301',
    fechaNacimiento: '2002-05-14',
    comunaResidencia: 'Ñuñoa',
    comunaElectoral: 'Ñuñoa',
    contactoEmergencia: 'Marcela Vera (madre) +56 9 7112 9004',
    votoPoliticoEstado: 'en_fe',
    votoPoliticoDetalle: 'Frente Estudiantil',
  },
  {
    rutBody: '21123456',
    region: 'Valparaíso',
    nombre: 'Martín Andrés Pérez Soto',
    pronombres: 'él',
    tipoInstitucion: 'Universidad Estatal',
    casaEstudios: 'Universidad de Valparaíso',
    carreraNivel: 'Derecho',
    generacion: '2023',
    cargoInterno: 'Delegado de Base',
    cargoExterno: 'Ninguno',
    mail: 'martin.perez@ejemplo.cl',
    telefonoContacto: '+56 9 9321 4410',
    fechaNacimiento: '2003-11-02',
    comunaResidencia: 'Valparaíso',
    comunaElectoral: 'Viña del Mar',
    contactoEmergencia: 'Jorge Pérez (padre) +56 9 9001 2345',
    votoPoliticoEstado: 'otro_frente',
    votoPoliticoDetalle: 'Frente Territorial',
  },
  {
    rutBody: '20987654',
    region: 'Biobío',
    nombre: 'Valentina Ignacia Díaz Ríos',
    pronombres: 'ella / elle',
    tipoInstitucion: 'Universidad Privada Tradicional (CRUCH)',
    casaEstudios: 'Universidad de Concepción',
    carreraNivel: 'Pedagogía en Historia',
    generacion: '2021',
    cargoInterno: 'Vocera Regional Biobío',
    cargoExterno: 'Secretaría General FEC',
    mail: 'valentina.diaz@ejemplo.cl',
    telefonoContacto: '+56 9 7654 2219',
    fechaNacimiento: '2001-03-27',
    comunaResidencia: 'Concepción',
    comunaElectoral: 'Concepción',
    contactoEmergencia: 'Paula Ríos (hermana) +56 9 8877 1234',
    votoPoliticoEstado: 'desconocido',
    votoPoliticoDetalle: 'Pendiente de doble chequeo',
  },
  {
    rutBody: '21876543',
    region: 'La Araucanía',
    nombre: 'Joaquín Emilio Ñanco López',
    pronombres: 'él',
    tipoInstitucion: 'Universidad Estatal',
    casaEstudios: 'Universidad de La Frontera',
    carreraNivel: 'Ingeniería Civil Informática',
    generacion: '2024',
    cargoInterno: 'Militante de Base',
    cargoExterno: 'Ninguno',
    mail: 'joaquin.nanco@ejemplo.cl',
    telefonoContacto: '+56 9 6543 9981',
    fechaNacimiento: '2005-08-19',
    comunaResidencia: 'Temuco',
    comunaElectoral: 'Padre Las Casas',
    contactoEmergencia: 'Rosa López (madre) +56 9 6234 5511',
    votoPoliticoEstado: 'sin_registro',
    votoPoliticoDetalle: 'Sin registro en Frente Estudiantil',
  },
  {
    rutBody: '19654321',
    region: 'Los Ríos',
    nombre: 'Isidora Belén González Núñez',
    pronombres: 'elle',
    tipoInstitucion: 'Universidad Privada Tradicional (CRUCH)',
    casaEstudios: 'Universidad Austral de Chile',
    carreraNivel: 'Ciencias Políticas',
    generacion: '2020',
    cargoInterno: 'Comisión de Formación',
    cargoExterno: 'Delegada de Género FEUACh',
    mail: 'isidora.gonzalez@ejemplo.cl',
    telefonoContacto: '+56 9 5123 7782',
    fechaNacimiento: '2000-01-11',
    comunaResidencia: 'Valdivia',
    comunaElectoral: 'Valdivia',
    contactoEmergencia: 'Carlos González (tío) +56 9 5444 3322',
    votoPoliticoEstado: 'en_fe',
    votoPoliticoDetalle: 'Frente Estudiantil',
  },
  {
    rutBody: '22111222',
    region: 'Coquimbo',
    nombre: 'Tomás Eduardo Castro Araya',
    pronombres: 'él',
    tipoInstitucion: 'Enseñanza Media / Liceo',
    casaEstudios: 'Liceo Gregorio Cordovez',
    carreraNivel: '4° Medio',
    generacion: '2026',
    cargoInterno: 'Coordinación Secundaria',
    cargoExterno: 'Centro de Estudiantes',
    mail: 'tomas.castro@ejemplo.cl',
    telefonoContacto: '+56 9 4412 8890',
    fechaNacimiento: '2008-06-30',
    comunaResidencia: 'La Serena',
    comunaElectoral: 'La Serena',
    contactoEmergencia: 'Claudia Araya (madre) +56 9 4099 1122',
    votoPoliticoEstado: 'sin_registro',
    votoPoliticoDetalle: 'Sin registro en Frente Estudiantil',
  },
  {
    rutBody: '20333444',
    region: 'Antofagasta',
    nombre: 'Fernanda Paz Olivares Cortés',
    pronombres: 'ella',
    tipoInstitucion: 'Instituto Profesional (IP)',
    casaEstudios: 'Inacap Antofagasta',
    carreraNivel: 'Trabajo Social',
    generacion: '2023',
    cargoInterno: 'Encargada de Finanzas',
    cargoExterno: 'Ninguno',
    mail: 'fernanda.olivares@ejemplo.cl',
    telefonoContacto: '+56 9 9102 3344',
    fechaNacimiento: '2002-12-08',
    comunaResidencia: 'Antofagasta',
    comunaElectoral: 'Antofagasta',
    contactoEmergencia: 'Luis Olivares (padre) +56 9 8201 9988',
    votoPoliticoEstado: 'en_fe',
    votoPoliticoDetalle: 'Frente Estudiantil',
  },
  {
    rutBody: '21555666',
    region: 'Maule',
    nombre: 'Antonia Javiera Rojas Peña',
    pronombres: 'ella',
    tipoInstitucion: 'Centro de Formación Técnica (CFT)',
    casaEstudios: 'CFT San Agustín',
    carreraNivel: 'Técnico en Enfermería',
    generacion: '2024',
    cargoInterno: 'Militante de Base',
    cargoExterno: 'Vocalía de Salud',
    mail: 'antonia.rojas@ejemplo.cl',
    telefonoContacto: '+56 9 7781 6650',
    fechaNacimiento: '2004-09-15',
    comunaResidencia: 'Talca',
    comunaElectoral: 'Talca',
    contactoEmergencia: 'María Peña (madre) +56 9 7781 0011',
    votoPoliticoEstado: 'otro_frente',
    votoPoliticoDetalle: 'Frente de Trabajadoras y Trabajadores',
  },
];

export const DEMO_PADRON_MEMBERS: DemoSeedMember[] = RAW_DEMO_MEMBERS.map((m) => {
  const { rut, rutKey } = makeValidRut(m.rutBody);
  const { rutBody: _ignored, ...rest } = m;
  return {
    ...rest,
    rut,
    rutKey,
    nombreNormalizado: normalizeUpperNoAccents(m.nombre),
  };
});

export const DEMO_VOTE_RECORDS: DemoSeedVote[] = [
  ...DEMO_PADRON_MEMBERS.filter((m) => m.votoPoliticoEstado !== 'desconocido').map((m) => {
    const strictName = toStrictVoteLookupName(m.nombre, 'nombres_apellidos');
    return {
      nameKey: buildStrictVoteKey(strictName),
      nombreNormalizado: strictName,
      enFrenteEstudiantil: m.votoPoliticoEstado === 'en_fe',
      frenteActual: m.votoPoliticoDetalle,
      region: m.region,
      fuente: 'Nómina de demostración',
    };
  }),
  {
    nameKey: buildStrictVoteKey(
      toStrictVoteLookupName('Valentina Ignacia Díaz Ríos', 'nombres_apellidos')
    ),
    nombreNormalizado: toStrictVoteLookupName('Valentina Ignacia Díaz Ríos', 'nombres_apellidos'),
    enFrenteEstudiantil: true,
    frenteActual: 'Frente Estudiantil',
    region: 'Biobío',
    fuente: 'Doble chequeo nominal',
  },
];

// RUT válido intencionalmente NO incluido en el padrón de demostración
export const DEMO_NOT_FOUND_RUT = makeValidRut('21999888').rut;

export const DEMO_QUICK_TESTS = [
  {
    label: 'En padrón + voto en FE',
    rut: DEMO_PADRON_MEMBERS[0].rut,
    nombre: DEMO_PADRON_MEMBERS[0].nombreNormalizado,
  },
  {
    label: 'En padrón + otro frente',
    rut: DEMO_PADRON_MEMBERS[1].rut,
    nombre: DEMO_PADRON_MEMBERS[1].nombreNormalizado,
  },
  {
    label: 'Doble chequeo nominal',
    rut: DEMO_PADRON_MEMBERS[2].rut,
    nombre: DEMO_PADRON_MEMBERS[2].nombreNormalizado,
  },
  {
    label: 'No figura en padrón',
    rut: DEMO_NOT_FOUND_RUT,
    nombre: '',
  },
];
