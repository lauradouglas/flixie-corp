import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFileSync } from 'node:fs';
import {defineConfig} from 'vite';

import { ids, examples, titleData } from './src/catalogData';
import { guideLinksFor } from './src/editorial/guideLinks';
import { escapeArtworkPaths } from './scripts/lib/artwork-data.mjs';

export default defineConfig(({command, isSsrBuild}) => {
  const browser = command === 'build' && !isSsrBuild;
  return {
    plugins: [react(), tailwindcss(), browser && {
      name: 'flixie-artwork-identifiers',
      // Run after minification so it cannot turn the escapes back into paths.
      renderChunk: { order: 'post', handler(code) {
        const escaped = escapeArtworkPaths(code);
        return escaped === code ? null : {code: escaped, map: null};
      } },
    }],
    define: browser ? {
      __GUIDE_LINKS__: JSON.stringify(guideLinksFor(JSON.parse(
        readFileSync(path.resolve(__dirname, '.generated/published-picks.json'), 'utf8')
      ).posts)),
      __CATALOG_IDS__: JSON.stringify(ids),
      __HOME_EXAMPLES__: JSON.stringify(examples),
      __CATALOG_CARDS__: JSON.stringify(titleData.titles.map(({id, kind, title, posterPath, releaseDate, genres}) =>
        ({id, kind, title, posterPath, releaseDate, genres}))),
    } : {},
    resolve: {
      alias: {
        ...(browser ? {
          './catalogData': path.resolve(__dirname, 'src/catalogData.browser.ts'),
          '../catalogData': path.resolve(__dirname, 'src/catalogData.browser.ts'),
        } : {}),
        '@': path.resolve(__dirname, '.'),
        ...(command === 'build' ? {
          '../catalog/discovery.json': path.resolve(__dirname, '.generated/discovery.json'),
          './flixie-picks.json': path.resolve(__dirname, browser
            ? 'src/editorial/picksData.browser.ts'
            : '.generated/published-picks.json'),
        } : {}),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
