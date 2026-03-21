import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { schema } from './src/schemas';

export default defineConfig({
  // `bunx sanity dev` uses its own Vite server with envPrefix: 'SANITY_STUDIO_'
  // so only SANITY_STUDIO_* vars are exposed to the browser in Studio context.
  // Astro exposes PUBLIC_* vars. Both are set in .env to the same values.
  projectId:
    import.meta.env.SANITY_STUDIO_PROJECT_ID ||
    import.meta.env.PUBLIC_SANITY_PROJECT_ID,
  dataset:
    import.meta.env.SANITY_STUDIO_DATASET ||
    import.meta.env.PUBLIC_SANITY_DATASET,

  plugins: [
    structureTool(),
    // Optional extension point: add presentationTool() here when you want
    // live Visual Editing (requires switching to output: 'server' + adapter).
  ],

  schema,
});
