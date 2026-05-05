import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { dashboardTool } from '@sanity/dashboard';
import { netlifyWidget } from 'sanity-plugin-dashboard-widget-netlify';
import { schema } from './src/schemas';

export default defineConfig({
  // SANITY_STUDIO_* → exposed by Sanity CLI's Vite server (bunx sanity dev)
  // PUBLIC_*        → exposed by Astro's Vite server (bun run dev)
  // Both point to the same values. SANITY_STUDIO_* takes priority because
  // this file runs in the Studio browser context, not in Astro pages.
  projectId: import.meta.env.SANITY_STUDIO_PROJECT_ID ?? import.meta.env.PUBLIC_SANITY_PROJECT_ID,
  dataset:   import.meta.env.SANITY_STUDIO_DATASET    ?? import.meta.env.PUBLIC_SANITY_DATASET,

  plugins: [
    structureTool(),
    dashboardTool({
      widgets: [
        {
          name: 'netlify',
          options: {
            title: 'Test de Despliegue Manual - PoC',
            sites: [
              {
                name: 'Astro Sanity PoC',
                // Replace 'POC_NETLIFY_API_ID' with your actual Netlify site ID
                // Found in: Netlify Dashboard → Site settings → Site information → Site ID
                siteId: 'POC_NETLIFY_SITE_ID',
                // Replace 'POC_NETLIFY_BUILD_HOOK' with your build hook URL
                // Create in: Netlify → [Site] → Site settings → Build & deploy → Build hooks
                // Format: https://api.netlify.com/build_hooks/{build_hook_id}
                buildHookId: 'POC_NETLIFY_BUILD_HOOK',
              },
            ],
          },
        },
      ],
    }),
    // Optional extension point: add presentationTool() here when you want
    // live Visual Editing (requires switching to output: 'server' + adapter).
  ],

  schema,
});
