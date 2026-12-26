import { build } from 'esbuild';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const result = await build({
  entryPoints: ['app.jsx'], bundle: true, minify: true, outfile: 'app.js',
  target: ['es2022'], jsx: 'automatic', charset: 'utf8', metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'inline', banner: { js: '/* Generated from app.jsx. Run pnpm build. Licenses: THIRD_PARTY_NOTICES.txt */' },
});

// Carry notices for bundled packages, without shipping the build environment.
const licenses = new Map();
for (const input of Object.keys(result.metafile.outputs['app.js'].inputs)) {
  if (!input.includes('node_modules/')) continue;
  let dir = dirname(resolve(input));
  while (dir.includes('node_modules')) {
    if (existsSync(join(dir, 'package.json'))) {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json')));
      if (pkg.name && pkg.version) {
        const key = pkg.name + ' ' + pkg.version;
        if (!licenses.has(key)) {
          const file = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-MIT', 'license'].map(f => join(dir, f)).find(existsSync);
          licenses.set(key, file ? readFileSync(file, 'utf8').trim() : pkg.license || '');
        }
        break;
      }
    }
    dir = dirname(dir);
  }
}
writeFileSync('THIRD_PARTY_NOTICES.txt', [...licenses.keys()].sort().map(key =>
  key + '\n' + licenses.get(key)).join('\n\n').replace(/\r/g, '').replace(/[ \t]+$/gm, '') + '\n');
const js = readFileSync('app.js');
console.log('Bundle:', js.length, 'bytes;', gzipSync(js).length, 'gzip bytes;', licenses.size, 'package notices');
