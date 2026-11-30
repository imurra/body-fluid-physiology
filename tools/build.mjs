// Rebuild index.html from src/: bundles src/BedsideFlow.tsx (React from the inlined UMD scripts
// already in index.html) and inlines src/styles.css. Usage: node tools/build.mjs [path-to-esbuild-module]
// Needs esbuild (npm i esbuild); React and ReactDOM are not bundled.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const esbuild = await import(process.argv[2] ?? 'esbuild');

const entry = `import React from 'react'; import App from './BedsideFlow';
window.ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App));`;
const out = await esbuild.build({
  stdin: { contents: entry, resolveDir: resolve(root, 'src'), loader: 'tsx' },
  bundle: true, minify: true, format: 'iife', write: false, target: 'es2018',
  plugins: [{ name: 'react-global', setup(b) {
    b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'g' }));
    b.onLoad({ filter: /.*/, namespace: 'g' }, () => ({ contents: 'module.exports = window.React', loader: 'js' }));
  } }],
});
const js = out.outputFiles[0].text;
const css = readFileSync(resolve(root, 'src/styles.css'), 'utf8');

const file = resolve(root, 'index.html');
const html = readFileSync(file, 'utf8');
// Replace the first <style> block (app CSS) and the last <script> block (app bundle).
const s0 = html.indexOf('<style>'), s1 = html.indexOf('</style>', s0) + '</style>'.length;
let next = html.slice(0, s0) + '<style>' + css + '\n</style>' + html.slice(s1);
const j0 = next.lastIndexOf('<script>'), j1 = next.lastIndexOf('</script>') + '</script>'.length;
next = next.slice(0, j0) + '<script>\n' + js + '\n</script>' + next.slice(j1);
writeFileSync(file, next);
console.log(`index.html rebuilt: ${js.length} bytes JS, ${css.length} bytes CSS`);
