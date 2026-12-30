import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Only the built page gets the policy, the dev server needs inline scripts. */
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'",
      },
      injectTo: 'head-prepend',
    },
  ],
});

/** The licence of the font requires its text to be passed on. */
const licenses = (): Plugin => ({
  name: 'licenses',
  apply: 'build',
  generateBundle() {
    const source = readFileSync('node_modules/@fontsource/press-start-2p/LICENSE');
    this.emitFile({ type: 'asset', fileName: 'licenses/press-start-2p.txt', source });
  },
});

export default defineConfig({
  // Relative paths, so the build also works in a subfolder such as GitHub Pages.
  base: './',
  plugins: [contentSecurityPolicy(), licenses()],
  // `npm run phone` reaches the dev server through Tailscale.
  server: { allowedHosts: ['.ts.net'] },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
