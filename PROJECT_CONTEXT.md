# PROJECT_CONTEXT.md
> Archivo de contexto para agentes de IA. Leer antes de tocar cualquier archivo.

---

## Resumen del proyecto

**Nombre:** astro-sanity-poc  
**Tipo:** Sitio web estático (PoC)  
**Objetivo principal:** Demostrar una arquitectura donde todo el contenido de Sanity se descarga y procesa **exclusivamente en build-time**, resultando en un sitio 100% estático e independiente del CDN de Sanity una vez desplegado.

---

## Stack técnico

| Capa | Tecnología | Versión objetivo |
|------|------------|-----------------|
| Framework | Astro | ^4.x (SSG mode) |
| Runtime / Package manager | Bun | Latest stable |
| CMS | Sanity v3 | ^3.x |
| Integración Astro↔Sanity | @sanity/astro | Latest |
| Tipado de schemas | sanity (CLI types) | ^3.x |
| Optimización de imágenes | astro:assets | Built-in |
| Hosting | Netlify | — |

---

## Arquitectura de datos (build-time-only)

```
BUILD TIME                          RUNTIME (usuario)
─────────────────────────────────   ──────────────────────────────
Sanity API (useCdn: false)          HTML estático
       │                                   │
       ▼                            (sin llamadas a Sanity)
GROQ queries (src/lib/queries.ts)          │
       │                            Imágenes optimizadas
       ▼                            (servidas desde Netlify CDN)
Astro Content Collections
(src/content/config.ts)
       │
       ▼
Imágenes descargadas + optimizadas
via astro:assets
       │
       ▼
HTML estático generado
```

**Regla de oro:** Ningún archivo `.astro` ni componente puede hacer fetch a Sanity en runtime. Todo debe resolverse en `getStaticPaths()` o en los loaders de Content Collections.

---

## Estructura de archivos

```
astro-sanity-poc/
├── PROJECT_CONTEXT.md          ← Este archivo
├── astro.config.mjs            ← output: 'static', integración @sanity/astro
├── bun.lockb
├── package.json                ← scripts con bun/bunx
├── tsconfig.json               ← strict: true
├── netlify.toml                ← build: bun run build, publish: dist
├── sanity.config.ts            ← Sanity Studio config
├── sanity.cli.ts               ← Sanity CLI config
├── .env.example                ← Variables documentadas
├── .gitignore
├── src/
│   ├── content/
│   │   └── config.ts           ← Schemas de Content Collections (loaders desde Sanity)
│   ├── lib/
│   │   ├── sanity.ts           ← Cliente Sanity (useCdn: false, perspective: published)
│   │   ├── queries.ts          ← Todas las queries GROQ centralizadas
│   │   └── image.ts            ← Helper urlForImage con @sanity/image-url
│   ├── pages/
│   │   ├── index.astro         ← Home page
│   │   └── blog/
│   │       ├── index.astro     ← Listado de posts
│   │       └── [slug].astro    ← Post individual (getStaticPaths)
│   └── schemas/
│       ├── index.ts            ← Re-exporta todos los schemas
│       ├── post.ts             ← Schema Sanity: post
│       └── author.ts           ← Schema Sanity: author
└── public/
```

---

## Variables de entorno requeridas

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `PUBLIC_SANITY_PROJECT_ID` | ID del proyecto Sanity | `abc123de` |
| `PUBLIC_SANITY_DATASET` | Dataset de Sanity | `production` |
| `SANITY_API_READ_TOKEN` | Token de lectura (solo build-time) | `sk...` |

> ⚠️ `SANITY_API_READ_TOKEN` nunca debe exponerse al cliente. Se usa únicamente durante el build.

---

## Convenciones de código

### Queries GROQ
- **Todas** las queries deben vivir en `src/lib/queries.ts`.
- Exportar como constantes tipadas: `export const POST_QUERY = groq\`...\``.
- Nunca escribir queries inline en archivos `.astro`.
<>
### Imágenes
- Usar siempre `astro:assets` para imágenes provenientes de Sanity.
- El helper `urlForImage` en `src/lib/image.ts` genera URLs de Sanity image pipeline.
- En páginas `.astro`, usar `<Image>` de `astro:assets` con la URL generada.
- Objetivo: todas las imágenes optimizadas y servidas desde Netlify, no desde `cdn.sanity.io`.

### Cliente Sanity
```typescript
// src/lib/sanity.ts — configuración obligatoria
export const sanityClient = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID,
  dataset: import.meta.env.PUBLIC_SANITY_DATASET,
  apiVersion: '2024-01-01', // fecha fija, no 'latest'
  useCdn: false,            // SIEMPRE false — solo build-time
  perspective: 'published', // solo contenido publicado
  token: import.meta.env.SANITY_API_READ_TOKEN, // para draft-less fetch
});
```

### TypeScript
- `strict: true` en `tsconfig.json`.
- Inferir tipos desde schemas de Sanity usando `InferSchemaValues` o tipos generados.
- Todos los tipos de datos de Sanity deben estar definidos explícitamente en `src/types/` o co-localizados con sus schemas.

---

## Comandos principales

```bash
# Instalar dependencias
bun install

# Desarrollo local (Astro + Sanity Studio en paralelo)
bun run dev          # Astro dev server → http://localhost:4321
bunx sanity dev      # Sanity Studio   → http://localhost:3333

# Build de producción
bun run build

# Preview del build
bun run preview

# Gestión de tipos Sanity (opcional, si se usa sanity typegen)
bunx sanity typegen generate
```

---

## Decisiones de arquitectura importantes

### ¿Por qué Content Collections en lugar de fetch directo en .astro?
Astro Content Collections con loaders permiten:
1. Centralizar la fuente de datos.
2. Validación de schema en build-time con Zod.
3. TypeScript autocompletado en todas las páginas.
4. Un único punto de cambio si se migra de Sanity a otra fuente.

### ¿Por qué `useCdn: false`?
El CDN de Sanity puede tener latencia de caché de hasta 2 minutos. En build-time queremos siempre los datos más frescos del API. En runtime no importa porque no hay llamadas.

### ¿Por qué imágenes con astro:assets y no URLs directas de Sanity?
- Elimina la dependencia del CDN de Sanity en producción.
- Permite optimización automática (WebP, AVIF, lazy loading).
- Las imágenes se cachean en Netlify CDN junto con el resto del sitio.
- Cumple el objetivo de sitio 100% autónomo.

---

## Fuentes de documentación oficial

- Integración @sanity/astro: https://www.sanity.io/plugins/sanity-astro
- Tutorial blog Astro + Sanity: https://www.sanity.io/docs/developer-guides/sanity-astro-blog
- Template astro-sanity-clean: https://www.sanity.io/templates/astro-sanity-clean
- Astro Content Collections: https://docs.astro.build/en/guides/content-collections/
- Astro Assets: https://docs.astro.build/en/guides/images/

---

## Checklist de implementación

- [ ] `astro.config.mjs` con `output: 'static'` e integración `@sanity/astro`
- [ ] `src/lib/sanity.ts` con `useCdn: false`
- [ ] `src/lib/queries.ts` con queries GROQ tipadas
- [ ] `src/lib/image.ts` con helper de imágenes
- [ ] `src/content/config.ts` con loaders de Sanity
- [ ] Schemas de Sanity en `src/schemas/`
- [ ] Páginas con `getStaticPaths()` para rutas dinámicas
- [ ] `.env.example` documentado
- [ ] `netlify.toml` con build command de Bun
- [ ] `tsconfig.json` con `strict: true`
- [ ] Sin ninguna llamada a Sanity en runtime (verificar con `grep -r "sanityClient" src/pages`)
