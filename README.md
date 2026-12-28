# Padrón Nacional del Frente Estudiantil

Aplicación web responsiva (mobile-first) para la consulta por RUT, solicitud de correcciones, verificación de voto político y gestión administrativa de Secretaría General del Frente Estudiantil.

## Requisitos previos

- Cuenta en **GitHub**
- Cuenta en **Cloudflare** (Cloudflare Pages)
- Acceso al proyecto de **Firebase** (`gen-lang-client-0349415268`)

## 1. Subir a GitHub

Puedes conectar y sincronizar este repositorio directamente usando el botón **GitHub** de la plataforma, o subir los archivos manualmente:

```bash
git init
git add .
git commit -m "Versión inicial Padrón Nacional FE"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
git push -u origin main
```

## 2. Publicar en Cloudflare Pages desde GitHub

1. Ingresa al panel de **Cloudflare** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Selecciona tu repositorio de GitHub y la rama `main`.
3. Configura el build con estos valores exactos:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. En **Environment variables** (variables de entorno del build), agrega:
   - `NODE_VERSION` = `22`
5. Haz clic en **Save and Deploy**.

> El proyecto ya incluye `wrangler.jsonc` (enrutamiento SPA para Cloudflare Workers con Static Assets) y `public/_headers` (caché y compatibilidad con el popup de inicio de sesión de Google). No se requiere `public/_redirects`.

## 3. Paso obligatorio para el login de Secretaría General (Firebase Auth)

Para que el botón **Ingresa acá** funcione en tu dominio de Cloudflare:

1. Abre **Firebase Console** → proyecto `gen-lang-client-0349415268`.
2. Ve a **Authentication** → **Settings** → **Authorized domains**.
3. Agrega tu dominio de Cloudflare Pages (por ejemplo `tu-proyecto.pages.dev`) y tu dominio personalizado si usas uno.

## Estructura principal

- `src/components/PublicPortal.tsx` — Flujo público (consulta por RUT, ficha completa, alerta de RUT no verificado, verificación de voto político y guía de cambio de voto).
- `src/components/CorrectionForm.tsx` — Solicitud de corrección de datos (permite editar el RUT cuando no pudo verificarse).
- `src/components/VoteChangeGuide.tsx` — Instructivo y plantilla copiable para cambio de voto político.
- `src/components/SecretariaPanel.tsx` — Panel administrativo (**Resumen**, **Correcciones**, **Cambio de voto**, **Cargar Excel**, **Padrón** y **Panel VP**).
- `src/components/AdminImportPanel.tsx` — Importación de Excel/CSV para Padrón Nacional y Nómina de Voto Político, además de reinicio controlado.
- `src/services/padronService.ts` — Integración con Firestore (paginación sin límite de 500, consultas exactas y cargas en lote).
- `src/utils/excel.ts` — Parseo de Excel/CSV con manejo de fechas sin desfase horario y conservación de RUTs con alerta.
- `src/utils/rut.ts` y `src/utils/text.ts` — Normalización de RUT, nombres (apellidos primero o nombres primero) y fechas chilenas (`DD/MM/YYYY`).
- `firestore.rules` y `firebase.json` — Reglas de seguridad de Firestore listas para desplegar.
- `public/assets/` — Imagen del banner principal.

## Comandos locales

```bash
npm install
npm run dev      # Desarrollo local en puerto 3000
npm run lint     # Verificación TypeScript (tsc --noEmit)
npm run build    # Compilación de producción en /dist
npm run preview  # Vista previa local de /dist
```

## Desplegar reglas de Firestore manualmente (opcional)

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules
```
