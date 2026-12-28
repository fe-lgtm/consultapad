import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  writeBatch,
  type DocumentData,
  type FieldValue,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  type CorrectionRequest,
  type CorrectionStatus,
  type FieldChangeDiff,
  type ImportBatch,
  PADRON_FIELDS,
  type PadronFields,
  type PadronMember,
  type PoliticalVoteRecord,
  type VoteChangeRequest,
  type VoteChangeStatus,
  type VotoPoliticoEstado,
} from '../types/padron';
import type {
  PadronImportPreviewRow,
  VoteImportPreviewRow,
} from '../utils/excel';
import { formatRut, isValidRut, normalizeQueryRutKey } from '../utils/rut';
import {
  buildStrictVoteKey,
  normalizeUpperNoAccents,
  toStrictVoteLookupName,
} from '../utils/text';
import { DEMO_PADRON_MEMBERS, DEMO_VOTE_RECORDS } from '../data/demoData';

function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Consulta puntual en el Padrón Nacional por RUT exacto (incluye RUTs con DV pendiente de verificación).
 */
export async function lookupMemberByRut(rawRut: string): Promise<PadronMember | null> {
  const rutKey = normalizeQueryRutKey(rawRut);
  if (rutKey.length < 4 || rutKey.length > 40 || !/^[0-9A-Z_]+$/.test(rutKey)) {
    return null;
  }
  const path = `padron/${rutKey}`;
  try {
    const snap = await getDoc(doc(db, 'padron', rutKey));
    if (!snap.exists()) return null;
    return snap.data() as PadronMember;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Consulta puntual exclusivamente en el Padrón de Voto Político (/votoPolitico)
 * usando únicamente PRIMER_APELLIDO SEGUNDO_APELLIDO PRIMER_NOMBRE
 * (en MAYÚSCULAS y SIN TILDES).
 */
export async function lookupPoliticalVoteByName(
  strictQuery: string
): Promise<PoliticalVoteRecord | null> {
  const key = buildStrictVoteKey(strictQuery);
  if (!key || key.length < 2 || key.length > 160 || !/^[A-Z0-9_]+$/.test(key)) {
    return null;
  }
  const path = `votoPolitico/${key}`;
  try {
    const snap = await getDoc(doc(db, 'votoPolitico', key));
    if (!snap.exists()) return null;
    return snap.data() as PoliticalVoteRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Envía una solicitud pública de corrección de datos o incorporación.
 */
export async function submitCorrectionRequest(params: {
  rut: string;
  nombreReferencia: string;
  mailContacto: string;
  tipo: 'correccion' | 'incorporacion';
  comentario: string;
  changes: Record<string, FieldChangeDiff>;
}): Promise<string> {
  const rutKey = normalizeQueryRutKey(params.rut);
  if (rutKey.length < 4 || rutKey.length > 40 || !/^[0-9A-Z_]+$/.test(rutKey)) {
    throw new Error('El RUT ingresado no tiene un formato válido para registrar la solicitud.');
  }
  const changeKeys = Object.keys(params.changes);
  if (changeKeys.length === 0) {
    throw new Error('Debes modificar al menos un campo antes de enviar la solicitud.');
  }

  const sanitizedChanges: Record<string, FieldChangeDiff> = {};
  for (const key of changeKeys.slice(0, 16)) {
    const item = params.changes[key];
    sanitizedChanges[key] = {
      label: String(item.label ?? key).slice(0, 80),
      oldValue: String(item.oldValue ?? '').slice(0, 220),
      newValue: String(item.newValue ?? '').slice(0, 220),
    };
  }

  const rutDisplay = isValidRut(rutKey) ? formatRut(rutKey) : (params.rut.trim() || rutKey).slice(0, 32);
  const requestId = generateSafeId('cor');
  const path = `correctionRequests/${requestId}`;
  try {
    await setDoc(doc(db, 'correctionRequests', requestId), {
      rutKey,
      rutFormateado: rutDisplay,
      nombreReferencia: (params.nombreReferencia.trim() || 'Militante').slice(0, 160),
      mailContacto: params.mailContacto.trim().slice(0, 160),
      tipo: params.tipo,
      status: 'pendiente',
      comentario: params.comentario.trim().slice(0, 1000),
      notaAdmin: '',
      reviewedBy: '',
      changesCount: Object.keys(sanitizedChanges).length,
      changes: sanitizedChanges,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Registra que una persona marcó «Cambia tu voto político» para seguimiento de Secretaría General.
 */
export async function submitVoteChangeIntent(params: {
  rut: string;
  nombreCompleto: string;
  mail: string;
  casaEstudios: string;
  region: string;
  enPadron: boolean;
  estadoPrevioVoto: string;
  certificadoConfirmado: boolean;
}): Promise<string> {
  const rutKey = normalizeQueryRutKey(params.rut);
  if (rutKey.length < 4 || rutKey.length > 40 || !/^[0-9A-Z_]+$/.test(rutKey)) {
    throw new Error('El RUT ingresado no es válido.');
  }
  const nombreClean = params.nombreCompleto.trim();
  const nombreNormalizado = normalizeUpperNoAccents(nombreClean);
  if (nombreNormalizado.length < 2) {
    throw new Error('Debes indicar tu nombre completo.');
  }

  const rutDisplay = isValidRut(rutKey) ? formatRut(rutKey) : (params.rut.trim() || rutKey).slice(0, 32);
  const requestId = generateSafeId('vto');
  const path = `voteChangeRequests/${requestId}`;
  try {
    await setDoc(doc(db, 'voteChangeRequests', requestId), {
      rutKey,
      rutFormateado: rutDisplay,
      nombreCompleto: nombreClean.slice(0, 160),
      nombreNormalizado: nombreNormalizado.slice(0, 160),
      mail: params.mail.trim().slice(0, 160),
      casaEstudios: params.casaEstudios.trim().slice(0, 180),
      region: params.region.trim().slice(0, 120),
      enPadron: Boolean(params.enPadron),
      estadoPrevioVoto: params.estadoPrevioVoto.trim().slice(0, 160) || 'Sin registro en FE',
      certificadoConfirmado: Boolean(params.certificadoConfirmado),
      status: 'iniciado',
      notaAdmin: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/* ==================== ADMIN (Secretaría General) ==================== */

export async function checkIsAuthorizedAdmin(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (email === 'fe@frenteampliochile.cl' && emailVerified) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function fetchAllPaginated(
  path: string,
  orderField: string,
  direction: 'asc' | 'desc',
  pageSize: number
): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const docs: QueryDocumentSnapshot<DocumentData>[] = [];
  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  try {
    while (true) {
      const q: Query<DocumentData> = lastDoc
        ? query(
            collection(db, path),
            orderBy(orderField, direction),
            orderBy(documentId(), direction),
            startAfter(lastDoc),
            limit(pageSize)
          )
        : query(
            collection(db, path),
            orderBy(orderField, direction),
            orderBy(documentId(), direction),
            limit(pageSize)
          );
      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      for (const d of snap.docs) {
        docs.push(d);
      }
      if (snap.docs.length < pageSize) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
    return docs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPadronMembers(): Promise<PadronMember[]> {
  const docs = await fetchAllPaginated('padron', 'nombreNormalizado', 'asc', 500);
  return docs.map((d) => d.data() as PadronMember);
}

export async function fetchCorrectionRequests(): Promise<CorrectionRequest[]> {
  const docs = await fetchAllPaginated('correctionRequests', 'createdAt', 'desc', 250);
  return docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<CorrectionRequest, 'id'>),
  }));
}

export async function fetchVoteChangeRequests(): Promise<VoteChangeRequest[]> {
  const docs = await fetchAllPaginated('voteChangeRequests', 'createdAt', 'desc', 250);
  return docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<VoteChangeRequest, 'id'>),
  }));
}

export async function fetchImportBatches(): Promise<ImportBatch[]> {
  const path = 'importBatches';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ImportBatch, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPoliticalVotes(): Promise<PoliticalVoteRecord[]> {
  const docs = await fetchAllPaginated('votoPolitico', 'nombreNormalizado', 'asc', 500);
  return docs.map((d) => d.data() as PoliticalVoteRecord);
}

export async function fetchVotoPoliticoCount(): Promise<number> {
  const path = 'votoPolitico';
  try {
    const snap = await getCountFromServer(collection(db, path));
    return snap.data().count;
  } catch {
    return 0;
  }
}

/**
 * Actualiza el estado de una solicitud de corrección. Si se aprueba, aplica los cambios
 * directamente en el documento correspondiente de /padron/{rutKey}.
 */
export async function reviewCorrectionRequest(params: {
  request: CorrectionRequest;
  newStatus: CorrectionStatus;
  notaAdmin: string;
  adminEmail: string;
  applyToPadron: boolean;
}): Promise<void> {
  const reqPath = `correctionRequests/${params.request.id}`;
  try {
    if (params.newStatus === 'aprobada' && params.applyToPadron) {
      const padronRef = doc(db, 'padron', params.request.rutKey);
      const existingSnap = await getDoc(padronRef);
      const fieldUpdates: Partial<PadronFields> = {};
      for (const field of PADRON_FIELDS) {
        const diff = params.request.changes[field.key];
        if (diff) {
          fieldUpdates[field.key] = diff.newValue.slice(0, field.maxLength);
        }
      }

      if (existingSnap.exists()) {
        const updatePayload: Record<string, string | boolean | FieldValue> = {
          ...fieldUpdates,
          updatedAt: serverTimestamp(),
        };
        if (fieldUpdates.nombre) {
          updatePayload.nombreNormalizado = normalizeUpperNoAccents(fieldUpdates.nombre).slice(
            0,
            160
          );
        }
        if (fieldUpdates.rut) {
          const validNew = isValidRut(fieldUpdates.rut);
          updatePayload.rut = validNew ? formatRut(fieldUpdates.rut) : fieldUpdates.rut.slice(0, 32);
          updatePayload.rutVerificado = validNew;
          updatePayload.rutAlerta = validNew ? '' : 'Dígito verificador no coincide';
        }
        await updateDoc(padronRef, updatePayload);
      } else {
        const defaults: PadronFields = {
          region: fieldUpdates.region ?? '',
          nombre: fieldUpdates.nombre ?? params.request.nombreReferencia,
          pronombres: fieldUpdates.pronombres ?? '',
          tipoInstitucion: fieldUpdates.tipoInstitucion ?? '',
          casaEstudios: fieldUpdates.casaEstudios ?? '',
          carreraNivel: fieldUpdates.carreraNivel ?? '',
          generacion: fieldUpdates.generacion ?? '',
          cargoInterno: fieldUpdates.cargoInterno ?? '',
          cargoExterno: fieldUpdates.cargoExterno ?? '',
          rut: formatRut(params.request.rutKey),
          mail: fieldUpdates.mail ?? params.request.mailContacto,
          telefonoContacto: fieldUpdates.telefonoContacto ?? '',
          fechaNacimiento: fieldUpdates.fechaNacimiento ?? '',
          comunaResidencia: fieldUpdates.comunaResidencia ?? '',
          comunaElectoral: fieldUpdates.comunaElectoral ?? '',
          contactoEmergencia: fieldUpdates.contactoEmergencia ?? '',
        };
        await setDoc(padronRef, {
          rutKey: params.request.rutKey,
          ...defaults,
          nombreNormalizado: normalizeUpperNoAccents(defaults.nombre).slice(0, 160),
          votoPoliticoEstado: 'desconocido' as VotoPoliticoEstado,
          votoPoliticoDetalle: 'Pendiente de verificación',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await updateDoc(doc(db, 'correctionRequests', params.request.id), {
      status: params.newStatus,
      notaAdmin: params.notaAdmin.trim().slice(0, 1000),
      reviewedBy: params.adminEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, reqPath);
  }
}

/**
 * Revisa en una sola acción todas las solicitudes de corrección agrupadas de un mismo usuario (rutKey).
 * Aplica los cambios consolidados una sola vez en /padron/{rutKey} y actualiza cada documento del grupo.
 */
export async function reviewCorrectionRequestBatch(params: {
  requests: CorrectionRequest[];
  mergedChanges: Record<string, FieldChangeDiff>;
  newStatus: CorrectionStatus;
  notaAdmin: string;
  adminEmail: string;
  applyToPadron: boolean;
}): Promise<void> {
  if (params.requests.length === 0) return;
  const primaryReq = params.requests[params.requests.length - 1];
  const reqPath = `correctionRequests/${primaryReq.id}`;
  try {
    if (params.newStatus === 'aprobada' && params.applyToPadron) {
      const padronRef = doc(db, 'padron', primaryReq.rutKey);
      const existingSnap = await getDoc(padronRef);
      const fieldUpdates: Partial<PadronFields> = {};
      for (const field of PADRON_FIELDS) {
        const diff = params.mergedChanges[field.key];
        if (diff) {
          fieldUpdates[field.key] = diff.newValue.slice(0, field.maxLength);
        }
      }

      if (existingSnap.exists()) {
        const updatePayload: Record<string, string | boolean | FieldValue> = {
          ...fieldUpdates,
          updatedAt: serverTimestamp(),
        };
        if (fieldUpdates.nombre) {
          updatePayload.nombreNormalizado = normalizeUpperNoAccents(fieldUpdates.nombre).slice(
            0,
            160
          );
        }
        if (fieldUpdates.rut) {
          const validNew = isValidRut(fieldUpdates.rut);
          updatePayload.rut = validNew ? formatRut(fieldUpdates.rut) : fieldUpdates.rut.slice(0, 32);
          updatePayload.rutVerificado = validNew;
          updatePayload.rutAlerta = validNew ? '' : 'Dígito verificador no coincide';
        }
        await updateDoc(padronRef, updatePayload);
      } else {
        const defaults: PadronFields = {
          region: fieldUpdates.region ?? '',
          nombre: fieldUpdates.nombre ?? primaryReq.nombreReferencia,
          pronombres: fieldUpdates.pronombres ?? '',
          tipoInstitucion: fieldUpdates.tipoInstitucion ?? '',
          casaEstudios: fieldUpdates.casaEstudios ?? '',
          carreraNivel: fieldUpdates.carreraNivel ?? '',
          generacion: fieldUpdates.generacion ?? '',
          cargoInterno: fieldUpdates.cargoInterno ?? '',
          cargoExterno: fieldUpdates.cargoExterno ?? '',
          rut: formatRut(primaryReq.rutKey),
          mail: fieldUpdates.mail ?? primaryReq.mailContacto,
          telefonoContacto: fieldUpdates.telefonoContacto ?? '',
          fechaNacimiento: fieldUpdates.fechaNacimiento ?? '',
          comunaResidencia: fieldUpdates.comunaResidencia ?? '',
          comunaElectoral: fieldUpdates.comunaElectoral ?? '',
          contactoEmergencia: fieldUpdates.contactoEmergencia ?? '',
        };
        await setDoc(padronRef, {
          rutKey: primaryReq.rutKey,
          ...defaults,
          nombreNormalizado: normalizeUpperNoAccents(defaults.nombre).slice(0, 160),
          votoPoliticoEstado: 'desconocido' as VotoPoliticoEstado,
          votoPoliticoDetalle: 'Pendiente de verificación',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const batch = writeBatch(db);
    const notaClean = params.notaAdmin.trim().slice(0, 1000);
    const reviewerClean = params.adminEmail.slice(0, 160);
    for (const req of params.requests) {
      batch.update(doc(db, 'correctionRequests', req.id), {
        status: params.newStatus,
        notaAdmin: notaClean,
        reviewedBy: reviewerClean,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, reqPath);
  }
}

export async function reviewVoteChangeRequest(params: {
  id: string;
  newStatus: VoteChangeStatus;
  notaAdmin: string;
  adminEmail: string;
}): Promise<void> {
  const path = `voteChangeRequests/${params.id}`;
  try {
    await updateDoc(doc(db, 'voteChangeRequests', params.id), {
      status: params.newStatus,
      notaAdmin: params.notaAdmin.trim().slice(0, 500),
      reviewedBy: params.adminEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Elimina todos los documentos de una colección administrada (padron o votoPolitico)
 * mediante borrado paginado en lotes para permitir reinicios limpios.
 */
export async function resetManagedCollection(
  collectionName: 'padron' | 'votoPolitico'
): Promise<number> {
  const PAGE_SIZE = 350;
  let deleted = 0;
  try {
    while (true) {
      const q = query(
        collection(db, collectionName),
        orderBy(documentId()),
        limit(PAGE_SIZE)
      );
      const snap = await getDocs(q);
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
        deleted += 1;
      }
      await batch.commit();
      if (snap.docs.length < PAGE_SIZE) break;
    }
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, collectionName);
  }
}

/**
 * Importación en lotes de registros del Padrón Nacional (Excel/CSV).
 * Conserva también las filas cuyo RUT no pudo verificarse, marcándolas con rutVerificado=false.
 * Nunca borra el Padrón de Voto Político independiente al reemplazar el Padrón Nacional.
 */
export async function importPadronRows(params: {
  rows: PadronImportPreviewRow[];
  existingRutKeys: Set<string>;
  fileName: string;
  adminEmail: string;
  updateVotesFromFile: boolean;
  replaceExisting?: boolean;
}): Promise<{
  nuevos: number;
  actualizados: number;
  duplicados: number;
  eliminados: number;
  conAlertaRut: number;
}> {
  const validRows = params.rows.filter((r) => !r.error && !r.isDuplicateInFile);
  const duplicados = params.rows.filter((r) => r.isDuplicateInFile).length;
  const conAlertaRut = validRows.filter((r) => !r.rutVerificado).length;
  let eliminados = 0;
  const effectiveExisting = new Set(params.existingRutKeys);

  if (params.replaceExisting) {
    eliminados = await resetManagedCollection('padron');
    effectiveExisting.clear();
  }

  let nuevos = 0;
  let actualizados = 0;

  const CHUNK_SIZE = 180;
  for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
    const chunk = validRows.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const row of chunk) {
      const ref = doc(db, 'padron', row.rutKey);
      const exists = effectiveExisting.has(row.rutKey);
      if (exists) {
        actualizados += 1;
        batch.update(ref, {
          ...row.fields,
          nombreNormalizado: row.nombreNormalizado,
          votoPoliticoEstado: row.votoPoliticoEstado,
          votoPoliticoDetalle: row.votoPoliticoDetalle,
          rutVerificado: row.rutVerificado,
          rutAlerta: row.rutAlerta.slice(0, 200),
          updatedAt: serverTimestamp(),
        });
      } else {
        nuevos += 1;
        effectiveExisting.add(row.rutKey);
        batch.set(ref, {
          rutKey: row.rutKey,
          ...row.fields,
          nombreNormalizado: row.nombreNormalizado,
          votoPoliticoEstado: row.votoPoliticoEstado,
          votoPoliticoDetalle: row.votoPoliticoDetalle,
          rutVerificado: row.rutVerificado,
          rutAlerta: row.rutAlerta.slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (params.updateVotesFromFile && row.votoPoliticoEstado !== 'desconocido') {
        const strictName = toStrictVoteLookupName(row.fields.nombre, 'nombres_apellidos');
        const nameKey = buildStrictVoteKey(strictName);
        if (nameKey.length >= 2 && nameKey.length <= 160 && /^[A-Z0-9_]+$/.test(nameKey)) {
          batch.set(doc(db, 'votoPolitico', nameKey), {
            nameKey,
            nombreNormalizado: strictName.slice(0, 160),
            enFrenteEstudiantil: row.votoPoliticoEstado === 'en_fe',
            frenteActual: row.votoPoliticoDetalle.slice(0, 160),
            region: (row.fields.region ?? '').trim().slice(0, 120),
            fuente: params.fileName.slice(0, 120),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'padron');
    }
  }

  const batchId = generateSafeId('imp');
  try {
    await setDoc(doc(db, 'importBatches', batchId), {
      tipo: 'padron',
      archivo: params.fileName.slice(0, 200),
      procesados: validRows.length,
      nuevos,
      actualizados,
      duplicados,
      importadoPor: params.adminEmail.slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `importBatches/${batchId}`);
  }

  return { nuevos, actualizados, duplicados, eliminados, conAlertaRut };
}

/**
 * Importación en lotes de la nómina de voto político (indexada por MAYÚSCULAS SIN TILDES).
 * Si replaceExisting es true, borra primero la nómina anterior antes de cargar.
 */
export async function importPoliticalVoteRows(params: {
  rows: VoteImportPreviewRow[];
  fileName: string;
  adminEmail: string;
  replaceExisting?: boolean;
}): Promise<{ nuevos: number; duplicados: number; eliminados: number }> {
  const validRows = params.rows.filter((r) => !r.error && !r.isDuplicateInFile);
  const duplicados = params.rows.filter((r) => r.isDuplicateInFile).length;
  let eliminados = 0;

  if (params.replaceExisting) {
    eliminados = await resetManagedCollection('votoPolitico');
  }

  const CHUNK_SIZE = 300;
  for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
    const chunk = validRows.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const row of chunk) {
      batch.set(doc(db, 'votoPolitico', row.nameKey), {
        nameKey: row.nameKey,
        nombreNormalizado: row.nombreNormalizado,
        enFrenteEstudiantil: row.enFrenteEstudiantil,
        frenteActual: row.frenteActual.slice(0, 160),
        region: (row.region ?? '').trim().slice(0, 120),
        fuente: params.fileName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'votoPolitico');
    }
  }

  const batchId = generateSafeId('imp');
  try {
    await setDoc(doc(db, 'importBatches', batchId), {
      tipo: 'voto_politico',
      archivo: params.fileName.slice(0, 200),
      procesados: validRows.length,
      nuevos: validRows.length,
      actualizados: 0,
      duplicados,
      importadoPor: params.adminEmail.slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `importBatches/${batchId}`);
  }

  return { nuevos: validRows.length, duplicados, eliminados };
}

/**
 * Limpia y reindexa en lotes los registros ya existentes en /votoPolitico
 * al formato estricto PRIMER_APELLIDO SEGUNDO_APELLIDO PRIMER_NOMBRE (3 palabras, mayúsculas y sin tildes).
 */
export async function normalizeExistingPoliticalVotes(
  records: PoliticalVoteRecord[],
  order: 'apellidos_nombres' | 'nombres_apellidos'
): Promise<{ actualizados: number; eliminados: number; omitidos: number }> {
  const toWrite = new Map<
    string,
    {
      nameKey: string;
      nombreNormalizado: string;
      enFrenteEstudiantil: boolean;
      frenteActual: string;
      region: string;
      fuente: string;
    }
  >();
  const toDeleteKeys = new Set<string>();
  let omitidos = 0;

  for (const rec of records) {
    const cleanName = toStrictVoteLookupName(rec.nombreNormalizado, order);
    const newKey = buildStrictVoteKey(cleanName);
    if (!newKey || newKey.length < 2 || newKey.length > 160 || !/^[A-Z0-9_]+$/.test(newKey)) {
      omitidos += 1;
      continue;
    }
    if (newKey === rec.nameKey && cleanName === rec.nombreNormalizado) {
      continue;
    }

    const existingTarget = toWrite.get(newKey);
    if (!existingTarget || (!existingTarget.enFrenteEstudiantil && rec.enFrenteEstudiantil)) {
      toWrite.set(newKey, {
        nameKey: newKey,
        nombreNormalizado: cleanName.slice(0, 160),
        enFrenteEstudiantil: rec.enFrenteEstudiantil,
        frenteActual: (rec.frenteActual || '').slice(0, 160),
        region: (rec.region || '').trim().slice(0, 120),
        fuente: (rec.fuente || 'Normalización Panel VP').slice(0, 120),
      });
    }
    if (newKey !== rec.nameKey) {
      toDeleteKeys.add(rec.nameKey);
    }
  }

  const writeList = Array.from(toWrite.values());
  const CHUNK_SIZE = 200;
  for (let i = 0; i < writeList.length; i += CHUNK_SIZE) {
    const chunk = writeList.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, 'votoPolitico', item.nameKey), {
        ...item,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'votoPolitico');
    }
  }

  // Solo borramos claves antiguas que NO hayan quedado como destino válido
  const deleteList = Array.from(toDeleteKeys).filter((k) => !toWrite.has(k));
  for (let i = 0; i < deleteList.length; i += CHUNK_SIZE) {
    const chunk = deleteList.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const oldKey of chunk) {
      batch.delete(doc(db, 'votoPolitico', oldKey));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'votoPolitico');
    }
  }

  return {
    actualizados: writeList.length,
    eliminados: deleteList.length,
    omitidos,
  };
}

/**
 * Carga explícita y única de datos de demostración (8 registros chilenos válidos + nómina de voto).
 */
export async function seedDemoDataset(
  existingRutKeys: Set<string>,
  adminEmail: string
): Promise<{ nuevos: number; actualizados: number }> {
  const batch = writeBatch(db);
  let nuevos = 0;
  let actualizados = 0;

  for (const m of DEMO_PADRON_MEMBERS) {
    const ref = doc(db, 'padron', m.rutKey);
    if (existingRutKeys.has(m.rutKey)) {
      actualizados += 1;
      const { rutKey: _rk, ...updatable } = m;
      batch.update(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      nuevos += 1;
      batch.set(ref, {
        ...m,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const v of DEMO_VOTE_RECORDS) {
    batch.set(doc(db, 'votoPolitico', v.nameKey), {
      ...v,
      updatedAt: serverTimestamp(),
    });
  }

  const batchId = generateSafeId('seed');
  batch.set(doc(db, 'importBatches', batchId), {
    tipo: 'demo_seed',
    archivo: 'Datos de demostración Frente Estudiantil',
    procesados: DEMO_PADRON_MEMBERS.length,
    nuevos,
    actualizados,
    duplicados: 0,
    importadoPor: adminEmail.slice(0, 160),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { nuevos, actualizados };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'padron');
  }
}
