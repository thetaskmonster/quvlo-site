import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'
import { metaPixel } from './build/meta-pixel.ts'

// The site is hand-written static HTML: the One Roof homepage plus the legal and 404
// pages. public/ is copied as-is (fonts, the model's image sequences under /model/, the
// Studio Work pieces under /work/, and the homepage's CSS and JS under /assets/).
// /thank-you (the old "deposit received" page) was retired on 2026-10-27; it is in archive/old-site/.
// The previous site (the Agent Teardown homepage, its /demo and the package checkout) lives
// on the backup/agent-teardown-site branch and in archive/old-site/; none of it is built.
// The Meta pixel is off unless VITE_META_PIXEL_ENABLED=true (pixel/README.md); off adds nothing to the build.
export default defineConfig(({ mode }) => ({
  plugins: [metaPixel(loadEnv(mode, process.cwd(), 'VITE_META_PIXEL_'))],
  build: {
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        terms: resolve(__dirname, 'terms.html'),
        notfound: resolve(__dirname, '404.html'),
      },
    },
  },
}))
