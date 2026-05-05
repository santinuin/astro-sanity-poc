import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { dashboardTool } from '@sanity/dashboard';
import { NetlifyDeployWidget } from './src/dashboard/NetlifyDeployWidget';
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
          component: NetlifyDeployWidget,
        },
      ],
    }),
    // Optional extension point: add presentationTool() here when you want
    // live Visual Editing (requires switching to output: 'server' + adapter).
  ],

  schema,
});
