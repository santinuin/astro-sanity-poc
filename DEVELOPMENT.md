# Guía de desarrollo — astro-sanity-poc

> Documentación técnica del proyecto: stack, arquitectura, estructura de archivos, comandos y decisiones de diseño.

---

## Stack técnico

| Capa | Tecnología | Versión verificada |
|------|-----------|-----------------|
| Framework | Astro (SSG mode) | 6.0.8 |
| Runtime / Package manager | Bun | 1.3.11 |
| CMS | Sanity | 3.99.0 |
| Integración Astro ↔ Sanity | @sanity/astro | 3.3.1 |
| Cliente Sanity | @sanity/client | 7.20.0 |
| Rich text | astro-portabletext + @portabletext/types | ^0.11.x |
| Optimización de imágenes | astro:assets (built-in) | — |
| Hosting | Netlify | — |
| GROQ tag template | groq (standalone) | 3.99.0 |
| React (para @astrojs/react) | react + react-dom | 19.x |

> ⚠️ Las versiones son las verificadas en producción durante el desarrollo de este PoC.
> Para el proyecto real, correr `bun add astro@latest @sanity/astro@latest @sanity/client@latest`
> y verificar que `@sanity/astro` y `@sanity/client` sean versiones de mayor compatibles.

---

## Problemas encontrados y soluciones (PoC → Producción)

Todo lo que salió mal durante el desarrollo real de este PoC, documentado para no repetirlo.

### Problemas de código y configuración

| Problema | Causa | Solución |
|----------|-------|----------|
| `@sanity/astro` Studio rompe `output: 'static'` | Inyecta ruta con `prerender: false`, requiere adapter | Eliminar `studioBasePath` de `astro.config.mjs`. Studio solo vía `bunx sanity dev` o `sanity.studio` |
| `import sanity from '@sanity/astro'` → `is not a function` | Vite SSR carga CJS: el default export es `{ default: fn }` en vez de `fn` | Interop guard: `const sanity = _sanityPkg.default ?? _sanityPkg` |
| `import { groq } from '@sanity/client'` falla | En v6+ el tag `groq` fue separado al paquete `groq` | `import groq from 'groq'` (default export) |
| `LegacyContentConfigError` al actualizar a Astro v6 | El archivo se movió de `src/content/config.ts` a `src/content.config.ts` | Mover el archivo y actualizar los imports relativos |
| `InvalidContentEntryDataError` en colección `authors` | `asset->` en GROQ dereferencea el asset (devuelve `_id`) pero el schema Zod espera la referencia (`_ref`) | **Nunca usar `asset->` en queries de Content Collections.** Solo `image` o `mainImage` sin dereferencear |
| `InvalidContentEntryDataError` — `excerpt: received "object"` | Sanity devuelve `null` para campos vacíos. En JS `typeof null === "object"` → Zod reporta "object" en vez de null | Reemplazar `.optional()` por `.nullish()` en todos los campos escalares opcionales del schema |
| `InvalidContentEntryDataError` — `mainImage: Expected "object" received "object"` | La estructura anidada del objeto Sanity no coincide exactamente con el schema Zod estricto | Usar `z.any()` para objetos complejos (imágenes, author, body). La validación estructural profunda genera más problemas de los que resuelve con datos reales |
| `Configuration must contain 'projectId'` en el Studio browser | `bunx sanity dev` usa Vite con `envPrefix: 'SANITY_STUDIO_'`, no expone `PUBLIC_*` | Agregar `SANITY_STUDIO_PROJECT_ID` y `SANITY_STUDIO_DATASET` al `.env` local (mismos valores que `PUBLIC_*`) |
| `Request error` al guardar en Studio (error de escritura) | CORS sin "Allow credentials" bloqueaba requests POST credenciados | En sanity.io/manage → CORS origins: activar ✓ **Allow credentials** en cada origen |

### Problemas de deploy en Netlify

| Problema | Causa | Solución |
|----------|-------|----------|
| Netlify usa `npm` en vez de `bun` | Bun v1.3+ genera `bun.lock` (texto), Netlify solo detecta `bun.lockb` (binario antiguo) | Agregar `"packageManager": "bun@1.3.11"` al `package.json` |
| `bun.lock` no commiteado | Estaba en `.gitignore` por error | El lockfile **siempre debe commitearse** — es el equivalente a `package-lock.json` |
| `ERESOLVE` peer dependency en npm | `@sanity/astro@3.x` requiere `@sanity/client@^7.x`, no `^6.x` | `bun add @sanity/client@latest` para subir a v7 |
| `ETARGET: yaml@2.8.3 not found` | npm no encontraba versión específica del lockfile de bun | Se resolvió al migrar a bun (Netlify ya usaba bun tras el fix del `packageManager`) |
| Secret scan falla por `SANITY_STUDIO_*` | Netlify detectó los nombres de variable en `.env.example` | Comentar esas líneas en `.env.example` (son solo para uso local) |
| Secret scan falla por `PUBLIC_SANITY_PROJECT_ID` | Netlify escanea el build output y encuentra el valor embebido en el HTML (comportamiento esperado de `PUBLIC_*`) | Agregar en `netlify.toml`: `SECRETS_SCAN_OMIT_KEYS = "PUBLIC_SANITY_PROJECT_ID,PUBLIC_SANITY_DATASET"` |

### Regla para variables de entorno — resumen definitivo

| Variable | Tipo | Local `.env` | Netlify env vars | Commiteada en repo |
|----------|------|:---:|:---:|:---:|
| `PUBLIC_SANITY_PROJECT_ID` | Pública | ✓ | ✓ | Solo en `.env.example` como placeholder |
| `PUBLIC_SANITY_DATASET` | Pública | ✓ | ✓ | Solo en `.env.example` como placeholder |
| `SANITY_API_READ_TOKEN` | **Secreto** | ✓ | ✓ (sensitive) | ❌ Nunca |
| `SANITY_STUDIO_PROJECT_ID` | Pública | ✓ | ❌ No necesaria | ❌ Solo comentada en `.env.example` |
| `SANITY_STUDIO_DATASET` | Pública | ✓ | ❌ No necesaria | ❌ Solo comentada en `.env.example` |

> Las `SANITY_STUDIO_*` solo las necesita `bunx sanity dev` en local.
> En Netlify el Studio no se buildea — vive en `tu-proyecto.sanity.studio`.

---

## Arquitectura de datos (build-time-only)

El principio central del proyecto: **cero llamadas a Sanity en runtime**.

```
bun run build
      │
      ▼
src/content/config.ts  ←  loaders (una sola llamada a Sanity por colección)
      │       useCdn: false, perspective: 'published', token de lectura
      ▼
Astro Content Collections  (caché en memoria, solo durante el build)
      │
      ├──▶  páginas consumen datos vía getCollection() / getEntry()
      │     sin llamadas de red adicionales
      │
      └──▶  <Image src={cdn.sanity.io/…}>  descarga y optimiza cada imagen
                  │
                  ▼
            dist/  ←  HTML 100% estático + /_astro/*.webp
                       ninguna URL de cdn.sanity.io queda en el output final
```

**Regla de oro:** ningún archivo `.astro` ni componente puede importar `sanityClient` directamente. Todo el acceso a datos pasa por las Content Collections.

---

## Estructura de archivos

```
astro-sanity-poc/
├── PROJECT_CONTEXT.md           ← contexto para agentes IA (no modificar)
├── DEVELOPMENT.md               ← este archivo
├── astro.config.mjs             ← output: 'static', @sanity/astro, remotePatterns
├── package.json                 ← dependencias + scripts con bun
├── tsconfig.json                ← strict: true, extiende astro/tsconfigs/strict
├── netlify.toml                 ← bun run build, publish: dist, headers de caché
├── sanity.config.ts             ← Sanity Studio (structureTool, importa schemas)
├── sanity.cli.ts                ← CLI config (process.env, contexto Node.js)
├── .env.example                 ← variables documentadas con comentarios
├── .gitignore
├── src/
│   ├── env.d.ts                 ← tipos de ImportMetaEnv + ref a @sanity/astro/module
│   ├── content.config.ts        ← loaders de Sanity → colecciones 'posts' y 'authors' (Astro v6: movido de src/content/config.ts)
│   ├── lib/
│   │   ├── sanity.ts            ← createClient (useCdn:false, perspective:'published')
│   │   ├── queries.ts           ← todas las queries GROQ centralizadas
│   │   └── image.ts             ← urlForImage / getImageUrl con @sanity/image-url
│   ├── layouts/
│   │   └── Layout.astro         ← layout base con nav, OG tags, CSS custom properties
│   ├── components/
│   │   ├── PortableText.astro       ← wrapper de astro-portabletext
│   │   └── PortableTextImage.astro  ← imagen inline en rich text (optimizada en build)
│   ├── pages/
│   │   ├── index.astro          ← home: últimos 3 posts
│   │   └── blog/
│   │       ├── index.astro      ← listado completo de posts
│   │       └── [slug].astro     ← post individual (getStaticPaths desde la colección)
│   └── schemas/                 ← schemas de Sanity Studio
│       ├── index.ts             ← re-exporta todos los tipos
│       ├── post.ts              ← documento post (title, slug, author, body…)
│       ├── author.ts            ← documento author (name, slug, image, bio)
│       ├── category.ts          ← documento category (title, description)
│       └── blockContent.ts      ← tipo rich text (blockContent array)
└── public/                      ← assets estáticos (favicon, etc.)
```

---

## Variables de entorno

Copiar `.env.example` a `.env` y rellenar los valores antes de correr cualquier comando.

| Variable | Descripción | Ejemplo | ¿Expuesta al browser? |
|----------|-------------|---------|----------------------|
| `PUBLIC_SANITY_PROJECT_ID` | ID del proyecto en sanity.io/manage | `abc123de` | Sí (necesaria para el Studio embebido) |
| `PUBLIC_SANITY_DATASET` | Nombre del dataset | `production` | Sí |
| `SANITY_API_READ_TOKEN` | Token de lectura para el build | `skABC...` | **No** — solo build-time |

> `SANITY_API_READ_TOKEN` se crea en **sanity.io/manage → API → Tokens** con permisos **Viewer**.
> Nunca añadir este token a variables con prefijo `PUBLIC_`.

---

## Comandos principales

### Setup inicial (primera vez)

```bash
# 1. Instalar dependencias
bun install

# 2. Copiar variables de entorno
cp .env.example .env
# → editar .env con los valores reales

# 3. Inicializar proyecto en Sanity (escribe PROJECT_ID y DATASET en .env)
bunx sanity@latest init --env .env
```

### Desarrollo local

```bash
# Servidor de desarrollo de Astro  →  http://localhost:4321
bun run dev

# Sanity Studio standalone  →  http://localhost:3333
bun run sanity
# o: bunx sanity dev

# Nota: el Studio NO está embebido en la URL del dev server.
# @sanity/astro v1.x requiere output: 'hybrid' + adapter para embeber el Studio,
# lo cual es incompatible con el objetivo de output: 'static'.
# Acceso en producción: sanity.io/manage
```

### Build y preview

```bash
# Build de producción
# Descarga todo el contenido de Sanity, optimiza imágenes, genera HTML estático
bun run build

# Preview del build (sirve dist/ localmente)
bun run preview
```

### Herramientas opcionales

```bash
# Generar tipos TypeScript a partir de los schemas de Sanity
bun run typegen
# equivale a: bunx sanity typegen generate
# Genera sanity.types.ts en la raíz para tipado fuerte de queries GROQ
```

---

## Tabla de decisiones de diseño

| Archivo | Propósito | Decisiones clave |
|---------|-----------|-----------------|
| `astro.config.mjs` | Config del build de Astro | `output: 'static'`; sin `studioBasePath` (el Studio embebido requiere `output: 'hybrid'` + adapter, incompatible con SSG puro); `image.remotePatterns` permite que `<Image>` descargue desde cdn.sanity.io en build time; interop guard para el import CJS de `@sanity/astro` |
| `sanity.config.ts` | Config del Sanity Studio | Usa `import.meta.env` (contexto Vite/browser); importa schemas desde `./src/schemas` |
| `sanity.cli.ts` | Config de la Sanity CLI | Usa `process.env` (contexto Node.js puro, no Vite) |
| `netlify.toml` | Deploy en Netlify | `bun run build`; rewrite `/studio/*` → `index.html` (necesario para el hash-router del Studio); headers `immutable` para `/_astro/*` |
| `src/lib/sanity.ts` | Cliente de Sanity | `useCdn: false` (datos frescos en build), `perspective: 'published'`, autenticado con token — **nunca importar desde páginas `.astro`** |
| `src/lib/queries.ts` | Todas las queries GROQ | Fuente única de verdad; `groq` tag template del paquete `groq` (default import, no `@sanity/client`); `asset->` para resolver referencias de imagen |
| `src/lib/image.ts` | Helper de imágenes | `urlForImage()` para chaining fluido; `getImageUrl()` como shortcut con dimensiones — las URLs solo se usan como `src` de `<Image>`, nunca en el HTML final |
| `src/content/config.ts` | Loaders de Content Collections | `id = slug.current` para posts; `id = slug ?? _id` para authors; Zod schema valida la forma de los datos en build time; `body` como `z.array(z.any())` por la complejidad de Portable Text |
| `src/layouts/Layout.astro` | Layout HTML base | Meta OG, canonical URL dinámica, nav con enlace al Studio, CSS custom properties |
| `src/components/PortableText.astro` | Renderer de rich text | Registra `PortableTextImage` como renderer para nodos `_type: "image"` embebidos en el body |
| `src/components/PortableTextImage.astro` | Imagen en rich text | `getImageUrl()` → `<Image inferSize>` → descarga + optimización en build time |
| `src/pages/index.astro` | Página principal | `getCollection('posts')`, muestra los 3 más recientes |
| `src/pages/blog/index.astro` | Listado de posts | Todos los posts ordenados por fecha descendente; thumbnails via `<Image>` |
| `src/pages/blog/[slug].astro` | Post individual | `getStaticPaths()` desde la colección; imagen hero + avatar del autor via `<Image>`; body con `<PortableText>`; **cero imports de sanityClient** |
| `src/schemas/*.ts` | Schemas del Studio | `post`, `author`, `category`, `blockContent`; tipados con `defineField`/`defineType` de Sanity |

---

## Flujo de datos detallado

### En `bun run build`

1. Astro inicia el build con `output: 'static'`.
2. Los loaders en `src/content/config.ts` se ejecutan:
   - `posts` loader: llama a `sanityClient.fetch(ALL_POSTS_QUERY)` → mapea a `{ id: slug.current, ...post }`.
   - `authors` loader: llama a `sanityClient.fetch(ALL_AUTHORS_QUERY)` → mapea a `{ id: slug.current, ...author }`.
3. Astro valida cada entrada contra el schema Zod de la colección.
4. Las páginas se generan estáticamente:
   - `getCollection('posts')` devuelve los datos cacheados (sin llamadas de red).
   - `<Image src={url}>` descarga la imagen desde cdn.sanity.io, la optimiza (WebP/AVIF) y la guarda en `dist/_astro/`.
5. El resultado en `dist/` es HTML puro + assets locales. Ninguna URL de `cdn.sanity.io` aparece en el output final.

### En producción (usuario)

- El browser recibe HTML estático desde Netlify CDN.
- Las imágenes se sirven desde `/_astro/...` en Netlify CDN.
- Cero dependencias de `cdn.sanity.io` o `api.sanity.io`.

---

## Añadir contenido nuevo

1. Abrir Sanity Studio en `/studio` (dev) o en `sanity.io/manage`.
2. Crear y publicar posts/authors.
3. Hacer trigger de un nuevo deploy en Netlify (manualmente o via webhook).
4. El build descarga el contenido actualizado y regenera el sitio.

> Para automatizar re-deploys cuando se publica contenido en Sanity:
> **Sanity Manage → API → Webhooks** → apuntar al Deploy Hook de Netlify.

---

## Ampliar el proyecto (extension points)

- **Visual Editing / Presentation Tool**: cambiar `output: 'server'`, añadir adaptador `@astrojs/node`, agregar `presentationTool()` en `sanity.config.ts` y `VisualEditing` component en el layout.
- **Tipos generados**: correr `bun run typegen` para obtener `sanity.types.ts` y reemplazar los tipos manuales en queries y colecciones.
- **Más schemas**: añadir el archivo en `src/schemas/`, exportarlo desde `src/schemas/index.ts`, y crear la query GROQ correspondiente en `src/lib/queries.ts`.
- **Estilos**: el proyecto usa CSS vanilla con custom properties. Integrar Tailwind con `bunx astro add tailwind`.
