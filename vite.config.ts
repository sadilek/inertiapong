import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Only the built page gets the policy, the dev server needs inline scripts. */
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: (_html, { path }) => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'" +
          // Only the page that connects two phones talks to other servers.
          (path.endsWith('connect.html') ? "; connect-src 'self' wss:" : ''),
      },
      injectTo: 'head-prepend',
    },
  ],
});

/** All of these licences require their text to be passed on. */
const LICENSED = [
  '@fontsource/press-start-2p',
  '@noble/secp256k1',
  '@trystero-p2p/core',
  '@trystero-p2p/nostr',
  'trystero',
  'uqr',
];

const licenses = (): Plugin => ({
  name: 'licenses',
  apply: 'build',
  generateBundle() {
    for (const name of LICENSED) {
      const source = readFileSync(`node_modules/${name}/LICENSE`);
      this.emitFile({ type: 'asset', fileName: `licenses/${name.replace(/^@/, '').replace('/', '-')}.txt`, source });
    }
  },
});

export default defineConfig({
  // Relative paths, so the build also works in a subfolder such as GitHub Pages.
  base: './',
  plugins: [contentSecurityPolicy(), licenses()],
  // `npm run phone` reaches the dev server through Tailscale.
  server: { allowedHosts: ['.ts.net'] },
  build: { target: 'es2022', assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'connect.html'] } },
});
