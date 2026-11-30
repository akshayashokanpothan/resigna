// Builds what on-device transcription needs into public/transcriber (not
// committed): the worker that runs the speech model, bundled with esbuild, and
// the ONNX Runtime WebAssembly files, so browsers load them from Resigna.
// Runs before dev, build and e2e.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const out = join(process.cwd(), 'public', 'transcriber');
mkdirSync(join(out, 'ort'), { recursive: true });

// The transformers package hides its package.json, so start from its entry file.
const transformers = dirname(require.resolve('@huggingface/transformers'));
const ortDist = dirname(require.resolve('onnxruntime-web', { paths: [transformers] }));
const ortVersion = JSON.parse(readFileSync(join(ortDist, '..', 'package.json'), 'utf8')).version;
for (const name of ['ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.asyncify.mjs']) {
  const from = join(ortDist, name);
  if (!existsSync(from)) throw new Error(`Missing ${from}`);
  copyFileSync(from, join(out, 'ort', name));
}

await build({
  entryPoints: [join(process.cwd(), 'modules/research/transcription/transcribe.worker.ts')],
  outfile: join(out, 'worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
});
console.log(`Built the transcription worker (ONNX Runtime ${ortVersion}) into public/transcriber`);
