# Guía completa — Astro + Sanity + Bun + Netlify

> Documentación personal: qué es cada herramienta, cómo montarlo desde cero,
> qué hace cada archivo del proyecto, y cómo llevar esto a producción de forma
> segura y escalable para un portal de noticias.

---

## Índice

1. [¿Qué es cada herramienta y por qué usarla?](#1-qué-es-cada-herramienta-y-por-qué-usarla)
2. [Arquitectura del proyecto — cómo fluyen los datos](#2-arquitectura-del-proyecto--cómo-fluyen-los-datos)
3. [Setup desde cero — paso a paso](#3-setup-desde-cero--paso-a-paso)
4. [Qué hace cada archivo importante](#4-qué-hace-cada-archivo-importante)
5. [Cómo funciona Sanity Studio](#5-cómo-funciona-sanity-studio)
6. [Cómo funciona Astro Content Collections](#6-cómo-funciona-astro-content-collections)
7. [El ciclo de vida completo de una noticia](#7-el-ciclo-de-vida-completo-de-una-noticia)
8. [Tips de seguridad para producción](#8-tips-de-seguridad-para-producción)
9. [Tips de escalabilidad para un portal de noticias](#9-tips-de-escalabilidad-para-un-portal-de-noticias)
10. [Checklist antes de ir a producción](#10-checklist-antes-de-ir-a-producción)
11. [Problemas comunes y soluciones](#11-problemas-comunes-y-soluciones)

---

## Lecciones clave aprendidas en este PoC

> Leer esto antes de arrancar el proyecto real. Son los errores que ya cometimos una vez.

| # | Lección | Detalle |
|---|---------|---------|
| 1 | **Commitear el lockfile** | `bun.lock` NUNCA va en `.gitignore`. Sin él Netlify usa npm y falla |
| 2 | **Declarar el package manager** | `"packageManager": "bun@x.x.x"` en `package.json` es la señal más confiable para Netlify |
| 3 | **Versiones compatibles** | `@sanity/astro@3.x` requiere `@sanity/client@7.x`. Verificar compatibilidad al actualizar |
| 4 | **Nunca `asset->` en queries de loaders** | Dereferencear el asset rompe el schema Zod. Usar `image` sin dereferencear |
| 5 | **CORS con credentials** | Sin ✓ "Allow credentials" el Studio puede leer pero no guardar |
| 6 | **Dos prefijos de env vars** | `PUBLIC_*` = Astro. `SANITY_STUDIO_*` = CLI de Sanity en local. Son los mismos valores, distintos nombres |
| 7 | **`SANITY_STUDIO_*` solo en local** | No agregarlas a Netlify. No commitearlas en `.env.example` con valores reales |
| 8 | **Secret scanner de Netlify** | `PUBLIC_*` son públicas por diseño. Declarar en `netlify.toml`: `SECRETS_SCAN_OMIT_KEYS` |
| 9 | **Node.js >= 22.12** | Astro v6 y Sanity CLI lo requieren. Usar fnm/nvm para gestionar versiones |
| 10 | **Studio no embebible en `output: 'static'`** | `@sanity/astro` requiere `output: 'hybrid'` + adapter para el Studio. Para SSG puro, usar `sanity.studio` |

---

## 1. ¿Qué es cada herramienta y por qué usarla?

### Astro
Es el **framework web** que construye las páginas. Su característica principal es que
genera HTML estático en tiempo de build — el servidor corre una vez (al desplegar),
y el resultado son archivos `.html` que se sirven directísimo desde un CDN, sin
servidor corriendo en producción.

**Por qué es ideal para un portal de noticias:**
- Las páginas son archivos estáticos → velocidad máxima, sin latencia de servidor
- SEO excelente porque el HTML llega completo al browser (no hay JS que "hidrata")
- Hosting muy barato (Netlify tiene tier gratuito generoso)
- Escala infinitamente sin cambiar infraestructura

### Sanity
Es el **CMS headless** (Content Management System). Es donde los periodistas/editores
crean, editan y publican el contenido. Tiene dos partes:

- **Sanity Studio**: la interfaz visual donde se edita el contenido (es una app React)
- **Sanity API**: una API HTTP que expone el contenido almacenado en la nube de Sanity

Se llama "headless" porque el CMS solo gestiona el contenido, NO decide cómo se
muestra. Astro decide la presentación.

**Por qué es ideal:**
- Interfaz limpia para redactores no técnicos
- Consultas GROQ muy potentes (filtrar, ordenar, relacionar documentos)
- Imágenes con CDN automático, transformaciones al vuelo
- Plan gratuito generoso para empezar

### Bun
Es el **runtime y package manager**, reemplaza a Node.js + npm/yarn/pnpm.
Más rápido en casi todo: instalar dependencias, correr scripts, tests.
En este proyecto lo usamos principalmente como package manager (`bun install`)
y para correr los scripts (`bun run dev`).

### Netlify
Es el **hosting**. Recibe el código, ejecuta `bun run build`, y sirve los
archivos estáticos desde su red CDN global. También maneja:
- Dominio personalizado + HTTPS automático
- Deploy automático cuando haces push a GitHub
- Variables de entorno de producción (secrets)

---

## 2. Arquitectura del proyecto — cómo fluyen los datos

```
┌──────────────────────────────────────────────────────────────────┐
│                        TIEMPO DE BUILD                           │
│                                                                  │
│   Sanity API ──GROQ──▶ Content Collections ──▶ Astro genera HTML │
│   (useCdn:false)         (src/content.config.ts)    │            │
│                                                     │            │
│   cdn.sanity.io/img ──▶ astro:assets optimiza ──────┘            │
│                         (descarga + convierte a WebP)            │
└──────────────────────────────────────────────────────────────────┘
                                │
                                ▼
                    dist/ (HTML + assets locales)
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────┐
│                     PRODUCCIÓN (usuario)                         │
│                                                                  │
│   Browser ──▶ Netlify CDN ──▶ HTML estático                     │
│                                                                  │
│   ✗ Ninguna llamada a api.sanity.io                              │
│   ✗ Ninguna llamada a cdn.sanity.io                              │
│   ✓ Todo viene de Netlify CDN                                    │
└──────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│                   CICLO DE PUBLICACIÓN                           │
│                                                                  │
│   Editor publica en Sanity Studio                                │
│         │                                                        │
│         ▼                                                        │
│   Sanity dispara Webhook ──▶ Netlify Deploy Hook                 │
│         │                                                        │
│         ▼                                                        │
│   Netlify corre `bun run build` ──▶ nuevo deploy en ~1 min       │
└──────────────────────────────────────────────────────────────────┘
```

**La regla de oro de este proyecto:**
> Ningún archivo `.astro` llama directamente a Sanity en runtime.
> Todo el acceso a datos pasa por los Content Collection loaders.

---

## 3. Setup desde cero — paso a paso

### Prerrequisitos

```bash
# 1. Instalar Bun
curl -fsSL https://bun.sh/install | bash

# 2. Instalar Node.js >= 22.12 (requerido por Sanity CLI y Astro v6)
#    Recomendado: usar fnm (fast node manager)
curl -fsSL https://fnm.vercel.app/install | bash
fnm install 22
fnm use 22
node --version  # verificar que sea >= v22.12.0
```

### Paso 1 — Crear el proyecto Astro

```bash
bunx create-astro@latest mi-portal-noticias
cd mi-portal-noticias
```

Cuando pregunte, elegir:
- Template: **Empty** (o el más minimal)
- TypeScript: **Yes, strict**

### Paso 2 — Instalar dependencias

```bash
bun add astro@latest @astrojs/react@latest @sanity/astro@latest
bun add @sanity/client @sanity/image-url
bun add sanity
bun add groq
bun add react@latest react-dom@latest
bun add astro-portabletext @portabletext/types
bun add -d @types/react @types/react-dom typescript
```

### Paso 3 — Inicializar el proyecto en Sanity

```bash
# Esto crea el proyecto en sanity.io y escribe PUBLIC_SANITY_PROJECT_ID
# y PUBLIC_SANITY_DATASET en tu .env
npx sanity@latest init --env .env
```

> ⚠️ Usar `npx` (no `bunx`) para que use el Node.js del sistema.
> Elegir `production` como dataset cuando pregunte.
> Configurar MCP server para Claude Code si se desea.

### Paso 4 — Agregar variables de entorno faltantes

Editar `.env` y agregar:

```env
# Las PUBLIC_* las escribió el init automáticamente
PUBLIC_SANITY_PROJECT_ID=tu_project_id
PUBLIC_SANITY_DATASET=production

# Prefijo para Sanity Studio (mismo valor que PUBLIC_*)
SANITY_STUDIO_PROJECT_ID=tu_project_id
SANITY_STUDIO_DATASET=production

# Token de lectura build-time — crearlo en sanity.io/manage → API → Tokens
# Permisos: Viewer. NUNCA agregar prefijo PUBLIC_ a este token.
SANITY_API_READ_TOKEN=skTU_TOKEN_AQUI
```

### Paso 5 — Configurar CORS en Sanity

En **sanity.io/manage → tu proyecto → API → CORS origins**, agregar:
- `http://localhost:3333` ✓ Allow credentials
- `http://localhost:4321` ✓ Allow credentials
- `https://tu-dominio.netlify.app` ✓ Allow credentials (cuando lo tengas)

### Paso 6 — Crear los archivos de configuración

Ver la sección [Qué hace cada archivo importante](#4-qué-hace-cada-archivo-importante)
para entender qué va en cada uno.

Orden de creación recomendado:
1. `astro.config.mjs`
2. `sanity.config.ts` + `sanity.cli.ts`
3. `src/env.d.ts`
4. `src/lib/sanity.ts` → el cliente
5. `src/lib/queries.ts` → las queries GROQ
6. `src/lib/image.ts` → helper de imágenes
7. `src/schemas/*.ts` → los tipos de contenido
8. `src/content.config.ts` → los loaders
9. `src/layouts/Layout.astro`
10. `src/pages/*.astro`

### Paso 7 — Verificar que todo funciona

```bash
# Terminal 1: Astro dev server
bun run dev         # http://localhost:4321

# Terminal 2: Sanity Studio
bun run sanity      # http://localhost:3333
```

### Paso 8 — Crear contenido de prueba en Studio

1. Abrir `http://localhost:3333`
2. Crear un Author
3. Crear un Post, asignarle el Author, publicarlo
4. Ver la página en `http://localhost:4321/blog`

### Paso 9 — Deploy en Netlify

```bash
# Conectar el repositorio en netlify.com → Add new site → GitHub
# Netlify detecta el netlify.toml automáticamente

# En Netlify → Site settings → Environment variables, agregar:
# PUBLIC_SANITY_PROJECT_ID, PUBLIC_SANITY_DATASET, SANITY_API_READ_TOKEN
# SANITY_STUDIO_PROJECT_ID, SANITY_STUDIO_DATASET
```

### Paso 10 — Configurar el webhook de Sanity

En **Netlify → Site settings → Build hooks**, crear un hook y copiar la URL.
En **sanity.io/manage → tu proyecto → API → Webhooks**, crear:
- URL: la del hook de Netlify
- Trigger on: `publish`, `unpublish`, `delete`
- Dataset: `production`

Ahora cada vez que publiques en Sanity, Netlify re-buildea el sitio automáticamente.

---

## 4. Qué hace cada archivo importante

### `astro.config.mjs` — el corazón del build

```
Controla TODO el proceso de build de Astro:
- output: 'static' → genera HTML puro, sin servidor en producción
- integrations: [sanity(), react()] → activa los plugins
- image.remotePatterns → permite que <Image> descargue desde cdn.sanity.io
  en build time (las imágenes quedan locales en dist/)
```

**Decisión importante:** `output: 'static'` vs `output: 'server'`/`'hybrid'`
- `static` = sitio completamente estático, máxima velocidad, hosting barato
- `server` = SSR, necesitas un servidor corriendo 24/7, más flexible pero más caro
- `hybrid` = algunas páginas estáticas, algunas server-rendered (necesita adapter)

Para un portal de noticias que se actualiza mediante rebuilds automáticos,
`output: 'static'` es la opción correcta.

### `sanity.config.ts` — configura el Sanity Studio

```
Le dice al Studio:
- A qué proyecto conectarse (projectId + dataset)
- Qué tipos de documentos puede manejar (schema)
- Qué herramientas activar (structureTool para el editor estándar)
```

Este archivo corre en el BROWSER (el Studio es una app React). Por eso usa
`import.meta.env` con el prefijo `SANITY_STUDIO_` (que Sanity expone al browser).

### `sanity.cli.ts` — configura la CLI de Sanity

```
Le dice a los comandos de terminal (bunx sanity dev, bunx sanity deploy, etc.)
a qué proyecto conectarse. Corre en Node.js (no en el browser), por eso usa
process.env en vez de import.meta.env.
```

### `src/lib/sanity.ts` — el cliente de Sanity para el build

```typescript
// Este archivo crea la conexión con la API de Sanity.
// Se usa SOLO durante el build (en los Content Collection loaders).
// NUNCA se importa en archivos .astro de páginas.

createClient({
  useCdn: false,       // Siempre datos frescos del API (no del CDN cacheado)
  perspective: 'published', // Solo contenido publicado (nunca borradores)
  token: SANITY_API_READ_TOKEN, // Token de lectura (secret, no llega al browser)
})
```

### `src/lib/queries.ts` — todas las consultas GROQ

GROQ es el lenguaje de consulta de Sanity, similar a SQL pero para documentos JSON.

```
// Estructura básica de una query GROQ:
*                           → "todos los documentos"
[_type == "post"]           → filtrar por tipo
| order(publishedAt desc)   → ordenar
{ title, slug, author-> }   → proyectar campos (-> = hacer join/dereference)
[0]                         → tomar el primero
```

**Por qué centralizar las queries aquí:**
- Un solo lugar para cambiarlas
- Si cambia el schema, sabes exactamente dónde actualizar
- Fácil de reutilizar entre páginas

### `src/content.config.ts` — los loaders de Content Collections

```
Este es el archivo más importante para entender el flujo de datos.

Define "colecciones" (groups of content) y un "loader" por cada una.
El loader se ejecuta UNA SOLA VEZ en el build y fetcha todo el contenido.
El resultado queda en memoria y las páginas lo consumen sin más llamadas de red.

posts collection:
  loader → llama sanityClient.fetch(ALL_POSTS_QUERY) → devuelve array de posts
  schema → valida la forma de los datos con Zod (TypeScript en runtime)
  id → slug.current (se convierte en la URL de la página)
```

### `src/schemas/*.ts` — los tipos de contenido de Sanity

Estos archivos definen la estructura de los documentos en Sanity Studio:
qué campos tiene un Post, un Author, una Category, etc.

```
post.ts     → titulo, slug, autor (referencia), imagen, categorías, cuerpo
author.ts   → nombre, slug, imagen, bio
category.ts → título, descripción
blockContent.ts → el tipo rich-text (texto enriquecido con imágenes, links, etc.)
```

Son los mismos tipos que verá el editor en el Studio y los que traerá Astro en el build.

### `src/pages/blog/[slug].astro` — la página más importante

```astro
---
// getStaticPaths() le dice a Astro qué páginas generar.
// Devuelve una lista de slugs → Astro genera una página HTML por cada uno.
export async function getStaticPaths() {
  const posts = await getCollection('posts'); // datos del loader, sin llamadas de red
  return posts.map(post => ({
    params: { slug: post.id }, // → /blog/mi-noticia
    props: { post },           // → datos disponibles en la página
  }));
}
// En build time, esto genera tantas páginas /blog/[slug].html como posts haya.
---
```

### `netlify.toml` — instrucciones para Netlify

```toml
[build]
  command = "bun run build"   # comando que ejecuta Netlify
  publish = "dist"            # carpeta que sirve al público
```

### `.env` vs `.env.example`

| Archivo | ¿Se sube a Git? | Contiene |
|---------|-----------------|---------|
| `.env` | ❌ NUNCA | Valores reales (secretos incluidos) |
| `.env.example` | ✅ Sí | Estructura sin valores reales, como documentación |

---

## 5. Cómo funciona Sanity Studio

El Studio es una **aplicación React** que vive en `http://localhost:3333` (local)
o en `https://tu-proyecto.sanity.studio` (hosted). Los editores lo usan para:

```
1. Crear documentos (Posts, Authors, Categories)
2. Editar rich text con el editor visual (Portable Text)
3. Subir imágenes (van al CDN de Sanity automáticamente)
4. Publicar (el documento pasa de "draft" a "published")
```

**Draft vs Published:**
- Un documento recién creado es un **draft** (borrador)
- Solo cuando el editor hace click en "Publish" se convierte en **published**
- Nuestro cliente tiene `perspective: 'published'` → solo trae documentos publicados
- Esto significa que un borrador NUNCA aparece en el sitio hasta que se publica

**Los schemas definen la UI del Studio:**
```
src/schemas/post.ts → Sanity genera automáticamente el formulario de edición
                      con los campos title, slug, mainImage, body, etc.
```

Si necesitas un campo nuevo (ej. `breakingNews: boolean`), lo agregas al schema
y aparece automáticamente en el Studio.

---

## 6. Cómo funciona Astro Content Collections

Es el sistema de Astro para gestionar datos estructurados. En v6 funciona con loaders.

```
src/content.config.ts
│
├── defineCollection('posts')
│   ├── loader: async () => { fetch de Sanity → array de objetos }
│   └── schema: z.object({ title, slug, body... }) ← validación Zod
│
└── defineCollection('authors')
    ├── loader: async () => { fetch de Sanity → array de objetos }
    └── schema: z.object({ name, slug, image... })
```

**En las páginas:**
```typescript
import { getCollection, getEntry } from 'astro:content';

// Todos los posts
const posts = await getCollection('posts');

// Un post específico por id (= slug)
const post = await getEntry('posts', 'mi-noticia');
```

**Ventaja clave:** Astro ejecuta los loaders una vez en el build y cachea el resultado.
Las 50 páginas de tu blog llaman `getCollection()` pero no hacen 50 requests HTTP —
usan la misma caché en memoria.

---

## 7. El ciclo de vida completo de una noticia

```
1. REDACTOR escribe en Sanity Studio (localhost:3333 o sanity.studio)
   → crea el documento como "draft"
   → agrega título, texto, imágenes, categorías

2. EDITOR revisa y hace click en "Publish"
   → el documento cambia de draft a published en la base de datos de Sanity

3. SANITY dispara el Webhook configurado
   → POST request a la URL del Deploy Hook de Netlify

4. NETLIFY recibe el webhook y encola un nuevo build
   → ejecuta: bun run build

5. ASTRO build:
   → src/content.config.ts loaders fetcha los posts desde Sanity API
   → encuentra la nueva noticia (published)
   → genera /blog/slug-de-la-noticia.html
   → descarga y optimiza la imagen del post
   → genera index.html con la noticia en el listado

6. NETLIFY despliega los nuevos archivos estáticos
   → en ~30-90 segundos, la noticia está en vivo

7. USUARIO visita el sitio
   → recibe el HTML pre-generado desde el CDN de Netlify
   → cero llamadas a Sanity, cero servidores propios corriendo
```

---

## 8. Tips de seguridad para producción

### 8.1 Variables de entorno — la regla más importante

```
✅ PUBLIC_SANITY_PROJECT_ID   → puede estar en el browser (no es un secreto)
✅ PUBLIC_SANITY_DATASET       → puede estar en el browser
✅ SANITY_STUDIO_PROJECT_ID   → puede estar en el browser (mismo valor)
✅ SANITY_STUDIO_DATASET       → puede estar en el browser

❌ SANITY_API_READ_TOKEN       → NUNCA en el browser
                                 solo en el servidor/build
                                 nunca con prefijo PUBLIC_
```

En Netlify, configurar el `SANITY_API_READ_TOKEN` como variable de entorno
"sensitive" (Netlify la oculta en los logs).

### 8.2 Tokens de Sanity — principio de mínimo privilegio

Crear tokens con los permisos MÍNIMOS necesarios:

| Token | Permisos | Dónde se usa |
|-------|----------|--------------|
| Build read token | `Viewer` (solo lectura) | `SANITY_API_READ_TOKEN` en el build |
| Deploy token (si auto-deploy del Studio) | `Deploy Studio` | CI/CD únicamente |

**NUNCA** usar tokens con permisos de `Editor` o `Administrator` en el build.
Si alguien roba el token de build, solo puede leer — no puede modificar ni borrar contenido.

### 8.3 CORS — limitar los orígenes permitidos

En sanity.io/manage → API → CORS origins, tener SOLO:
```
http://localhost:3333    (dev)
http://localhost:4321    (dev)
https://tu-dominio.com   (producción)
https://tu-subdominio.netlify.app (producción)
```

**Nunca** agregar `*` (wildcard) — permitiría a cualquier sitio web hacer
requests a tu API de Sanity con las credenciales del usuario.

### 8.4 Headers de seguridad en Netlify

Agregar al `netlify.toml`:

```toml
[[headers]]
  for = "/*"
  [headers.values]
    # Evita que el sitio sea embebido en iframes de otros dominios (clickjacking)
    X-Frame-Options = "SAMEORIGIN"

    # Evita que el browser "adivine" el tipo de archivo (MIME sniffing)
    X-Content-Type-Options = "nosniff"

    # Solo enviar el dominio como referrer (no paths completos)
    Referrer-Policy = "strict-origin-when-cross-origin"

    # Content Security Policy — ajustar según lo que uses
    # Esta es una base conservadora para un blog estático
    Content-Security-Policy = "default-src 'self'; img-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'"

    # Evita enviar datos a terceros vía Feature Policy
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"

# Cache agresivo para assets con hash (Astro les pone hash automáticamente)
[[headers]]
  for = "/_astro/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
```

### 8.5 No exponer el Studio en producción

En este proyecto el Studio **no está embebido** en el build estático (lo eliminamos
porque `@sanity/astro` lo requiere en modo `hybrid`). Esto es un feature de seguridad:
- El Studio está en `sanity.studio` (hosting de Sanity) o en local
- No es accesible desde tu dominio de producción
- Solo las personas con cuenta en el proyecto de Sanity pueden acceder

Si en el futuro decides embeber el Studio (`studioBasePath: '/studio'` + adapter),
protegerlo con autenticación es crítico.

### 8.6 Dependencias — mantenerlas actualizadas

```bash
# Revisar dependencias desactualizadas
bunx npm-check-updates

# Ver vulnerabilidades conocidas
bun audit   # o: npx audit

# Actualizar todo (con cuidado, puede haber breaking changes)
bunx npm-check-updates -u && bun install
```

Configurar **Dependabot** en GitHub para recibir PRs automáticas de actualizaciones
de seguridad:
- En el repositorio → Settings → Security → Dependabot alerts → Enable

### 8.7 Sanitización del contenido

El contenido de Sanity es rich text (Portable Text). `astro-portabletext` lo
renderiza a HTML. Sanity escapa automáticamente el contenido, pero si en el futuro
permites HTML crudo (`_type: 'html'` en el schema), sanitizarlo con `sanitize-html`
antes de renderizarlo.

```typescript
// ❌ Nunca hacer esto sin sanitizar:
<div set:html={contenidoDeUsuario} />

// ✅ Siempre usar el componente <PortableText> que escapa automáticamente
<PortableText portableText={post.body} />
```

---

## 9. Tips de escalabilidad para un portal de noticias

### 9.1 Estructura de schemas recomendada para noticias

```typescript
// Tipos de documentos que vas a necesitar:
- article (o post)     → la noticia en sí
- author               → el periodista/redactor
- category             → sección (política, economía, deportes...)
- tag                  → etiquetas libres para SEO y filtros
- section              → secciones del sitio (puede solaparse con category)

// Tipos de objetos reutilizables:
- blockContent         → rich text estándar
- seo                  → objeto con title, description, og:image para SEO
- socialLinks          → links de redes sociales (para autores)
```

### 9.2 Estructura de URLs para SEO

Planear la estructura de URLs desde el principio:

```
/                          → home
/[seccion]/                → /politica/, /economia/, /deportes/
/[seccion]/[slug]/         → /politica/titulo-de-la-noticia/
/autor/[slug]/             → /autor/juan-perez/
/tag/[slug]/               → /tag/elecciones-2026/
```

Para implementar secciones en Astro con datos de Sanity:
```typescript
// src/pages/[section]/[slug].astro
export async function getStaticPaths() {
  const articles = await getCollection('articles');
  return articles.map(article => ({
    params: {
      section: article.data.category.slug.current,
      slug: article.id,
    },
    props: { article },
  }));
}
```

### 9.3 Paginación

Un portal de noticias puede tener miles de artículos. Paginar las páginas de listado:

```typescript
// src/pages/blog/[page].astro
export async function getStaticPaths() {
  const posts = await getCollection('posts');
  const pageSize = 20;
  const totalPages = Math.ceil(posts.length / pageSize);

  return Array.from({ length: totalPages }, (_, i) => ({
    params: { page: String(i + 1) },
    props: {
      posts: posts.slice(i * pageSize, (i + 1) * pageSize),
      totalPages,
      currentPage: i + 1,
    },
  }));
}
```

### 9.4 Sitemap e indexación SEO

```bash
bun add @astrojs/sitemap
```

```javascript
// astro.config.mjs
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://tu-portal.com', // requerido para el sitemap
  integrations: [sitemap(), ...],
});
```

Esto genera `/sitemap-index.xml` automáticamente con todas las URLs del sitio,
que Google usa para indexar el contenido.

### 9.5 Open Graph y meta tags para redes sociales

Cada noticia debe tener su imagen OG para que se vea bien cuando se comparte.
Extender el layout con los meta tags necesarios:

```astro
---
// En cada página de artículo
const ogImageUrl = article.data.mainImage
  ? getImageUrl(article.data.mainImage, { width: 1200, height: 630 })
  : '/default-og.png';
---
<meta property="og:image" content={ogImageUrl} />
<meta property="og:title" content={article.data.title} />
<meta property="og:description" content={article.data.excerpt} />
<meta name="twitter:card" content="summary_large_image" />
```

### 9.6 Tiempos de build — mantenerlos bajos

Con cientos o miles de noticias, el build puede volverse lento. Estrategias:

```
1. Usar la API de Sanity con proyecciones precisas:
   solo fetchear los campos que necesitas en cada query.
   La query del listado NO debe traer el `body` completo de cada artículo.

2. Incremental builds (futuro):
   Astro tiene soporte experimental para builds incrementales.
   Solo re-renderiza las páginas que cambiaron.

3. Content Collections caching:
   Astro cachea automáticamente los loaders en dev mode.

4. Dividir queries grandes:
   Si tienes 10.000 artículos, usar paginación en las queries GROQ
   con $limit y $offset para no traer todo de una vez.
```

### 9.7 Múltiples autores y roles

En el schema de `author`, agregar un campo `role`:
```typescript
defineField({
  name: 'role',
  type: 'string',
  options: {
    list: ['journalist', 'editor', 'photographer', 'columnist'],
  },
})
```

Los roles en Sanity (quién puede publicar, quién solo puede crear borradores)
se controlan desde sanity.io/manage → Members.

### 9.8 Internacionalización (i18n)

Si el portal va a tener múltiples idiomas:
```javascript
// astro.config.mjs
export default defineConfig({
  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'en'],
  },
});
```

En Sanity, el plugin oficial `@sanity/document-internationalization` gestiona
las traducciones de documentos.

---

## 10. Checklist antes de ir a producción

### Seguridad
- [ ] `SANITY_API_READ_TOKEN` configurado como variable sensitiva en Netlify
- [ ] CORS origins en Sanity incluyen SOLO el dominio de producción + localhost
- [ ] No hay tokens con permisos de escritura en las variables de entorno del build
- [ ] Headers de seguridad configurados en `netlify.toml`
- [ ] `.env` en `.gitignore` (verificar con `git status`)
- [ ] Dependencias sin vulnerabilidades conocidas (`bun audit`)

### SEO
- [ ] `site:` configurado en `astro.config.mjs` con la URL real
- [ ] `@astrojs/sitemap` instalado y generando sitemap
- [ ] Cada página tiene `<title>` y `<meta name="description">` únicos
- [ ] Open Graph tags en cada noticia
- [ ] Imágenes con atributo `alt` siempre

### Performance
- [ ] `bun run build` termina sin errores ni warnings rojos
- [ ] Imágenes servidas desde `/_astro/` (no desde cdn.sanity.io) — verificar en las DevTools
- [ ] Lighthouse score > 90 en Performance

### Netlify
- [ ] Variables de entorno configuradas: `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET`, `SANITY_API_READ_TOKEN` (sensitive)
- [ ] **NO** agregar `SANITY_STUDIO_*` a Netlify — solo son necesarias en local
- [ ] `"packageManager": "bun@x.x.x"` en `package.json` para que Netlify use bun
- [ ] `bun.lock` commiteado en el repo (nunca en `.gitignore`)
- [ ] `SECRETS_SCAN_OMIT_KEYS = "PUBLIC_SANITY_PROJECT_ID,PUBLIC_SANITY_DATASET"` en `netlify.toml`
- [ ] Webhook de Sanity apuntando al Deploy Hook de Netlify
- [ ] Dominio personalizado configurado (si aplica)
- [ ] HTTPS activo (Netlify lo hace automático)
- [ ] CORS de Sanity actualizado con el dominio de producción

### Contenido
- [ ] Al menos un Author creado y publicado en Sanity
- [ ] Al menos un Post creado y publicado en Sanity
- [ ] El build trae ese contenido correctamente
- [ ] Las imágenes se ven en producción

---

## 11. Problemas comunes y soluciones

Tabla completa incluyendo todos los problemas encontrados durante el desarrollo y deploy de este PoC.

### Errores de desarrollo local

| Error | Causa | Solución |
|-------|-------|---------|
| `Configuration must contain 'projectId'` al correr `bun run dev` | No existe `.env` o faltan las variables | Crear `.env` desde `.env.example` con valores reales |
| `Configuration must contain 'projectId'` en Studio browser | `bunx sanity dev` no expone `PUBLIC_*`, solo `SANITY_STUDIO_*` | Agregar `SANITY_STUDIO_PROJECT_ID` y `SANITY_STUDIO_DATASET` al `.env` local |
| `Request error` al **leer** en Studio | Origen no está en CORS | Agregar `http://localhost:3333` en sanity.io/manage → API → CORS origins |
| `Request error` al **guardar** en Studio | CORS sin "Allow credentials" bloquea requests POST | En CORS origins: activar ✓ **Allow credentials** en cada origen |
| `Unauthorized - Session not found` | Token inválido o ausente | Crear token Viewer en sanity.io/manage → API → Tokens |
| `LegacyContentConfigError` | Config en `src/content/config.ts` (path de Astro v5) | Mover a `src/content.config.ts` (Astro v6) y actualizar imports relativos |
| `InvalidContentEntryDataError` en imagen | Query usa `asset->` que dereferencea el asset; el schema Zod espera referencia | **Nunca usar `asset->` en queries.** Usar solo `image` o `mainImage` |
| `is not a function` al importar `@sanity/astro` | Vite SSR carga CJS: default export es objeto, no función | Guard: `const sanity = _sanityPkg.default ?? _sanityPkg` en `astro.config.mjs` |
| `groq` no existe en `@sanity/client` | En v6+ fue movido al paquete independiente `groq` | `import groq from 'groq'` (default export, no named) |
| `NoAdapterInstalled` con Studio embebido | `@sanity/astro` inyecta rutas con `prerender:false`, incompatible con `output:'static'` | Quitar `studioBasePath` del config. Studio vive en `sanity.studio` o `localhost:3333` |
| `EBADENGINE` warnings de Node.js | Node < 22.12 instalado en el sistema | `nvm install 22 && nvm use 22` (o fnm) |
| `bunx sanity@latest init` falla por versión de Node | Bun reporta Node v22.11.0 como `process.version` | Usar `npx sanity@latest init` (usa el Node del sistema) después de actualizar Node |

### Errores de deploy en Netlify

| Error | Causa | Solución |
|-------|-------|---------|
| Netlify usa `npm` en vez de `bun` | `bun.lock` en `.gitignore` o ausente; Netlify no lo detecta | 1) Commitear `bun.lock`. 2) Agregar `"packageManager": "bun@x.x.x"` al `package.json` |
| `ERESOLVE` peer dependency | `@sanity/astro@3.x` requiere `@sanity/client@^7.x` | `bun add @sanity/client@latest` |
| `ETARGET: yaml@x.x.x not found` | npm no resuelve versiones del lockfile de bun | Se resuelve al usar bun correctamente (fix del punto anterior) |
| Secret scan falla por `SANITY_STUDIO_*` | Netlify detecta nombres de variable en `.env.example` | Comentar esas líneas en `.env.example` — son solo para uso local |
| Secret scan falla por `PUBLIC_*` | El valor del project ID aparece en el HTML generado (comportamiento correcto de `PUBLIC_*`) | Agregar en `netlify.toml`: `SECRETS_SCAN_OMIT_KEYS = "PUBLIC_SANITY_PROJECT_ID,PUBLIC_SANITY_DATASET"` |
| Build falla por Node version | `astro.config.mjs` no carga correctamente en Netlify | Verificar `NODE_VERSION = "22"` en `netlify.toml` y `"packageManager"` en `package.json` |
