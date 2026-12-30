// Builds the demo into the folder given (default ./out): node demo/build.mjs [folder]
// Needs preact, three and esbuild (npm i preact three esbuild). The two bundles show how an app's build.mjs does it.
import { build } from 'esbuild';
import crypto from 'crypto'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(process.argv[2] || path.join(here, 'out')); fs.mkdirSync(out, { recursive: true });
const o = { bundle: true, format: 'iife', minify: true, target: 'es2020', logLevel: 'error', legalComments: 'none' };
// three.js goes into a bundle of its own that loads only when 3D opens. Its name carries its content (see 3d-table.md, "Offline and updates")
const js = (await build({ ...o, entryPoints: [path.join(here, '../entry.js')], write: false })).outputFiles[0].contents;
const name = `t3d.${crypto.createHash('sha1').update(js).digest('hex').slice(0, 10)}.js`; fs.writeFileSync(path.join(out, name), js);
await build({ ...o, entryPoints: [path.join(here, 'demo.jsx')], jsx: 'automatic', jsxImportSource: 'preact', define: { __T3D_FILE__: JSON.stringify(name) }, outfile: path.join(out, 'app.js') });
const css = ':root{--line:#444;--line2:#666;--accent:#c9973b;--panel:#222;--display:system-ui}*{box-sizing:border-box}body{margin:0;font:15px system-ui;color:#fff}#app{height:100vh;display:grid}.prompt{background:#1b1b20;padding:10px 16px;border:1px solid #2f7d4b;border-radius:10px}' + fs.readFileSync(path.join(here, '../table3d.css'), 'utf8');
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>3D table demo</title><style>${css}</style><div id="app"></div><script src="app.js"></script>`);
console.log(`built ${out}: app ${fs.statSync(path.join(out, 'app.js')).size >> 10} KB, 3D ${js.length >> 10} KB`);
