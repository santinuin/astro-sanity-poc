import { defineCliConfig } from 'sanity/cli';

// The CLI config runs in a Node.js context (not Vite), so we use process.env
// instead of import.meta.env.
export default defineCliConfig({
  api: {
    projectId: process.env.PUBLIC_SANITY_PROJECT_ID!,
    dataset: process.env.PUBLIC_SANITY_DATASET!,
  },
});
