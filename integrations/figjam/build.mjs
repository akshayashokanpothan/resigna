// Builds the FigJam plugin into integrations/figjam/dist: code.js (the main
// thread) and ui.html (the panel, with its script inlined, as Figma needs).
//   node integrations/figjam/build.mjs           build once
//   node integrations/figjam/build.mjs --watch   rebuild on change
//   node integrations/figjam/build.mjs --release the build published to Figma Community:
//                                                offers only the Resigna (GA) server
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, context } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'dist');
mkdirSync(out, { recursive: true });

const release = process.argv.includes('--release');

const common = {
  define: { __RELEASE__: release ? 'true' : 'false' },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2017',
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
};

const writeUi = {
  name: 'inline-ui',
  setup(b) {
    b.onEnd((result) => {
      if (result.errors.length) return;
      const js = result.outputFiles?.[0]?.text ?? '';
      const html = readFileSync(join(here, 'src', 'ui.html'), 'utf8').replace('/* ui.js */', () =>
        js.replace(/<\/script/gi, '<\\/script'),
      );
      writeFileSync(join(out, 'ui.html'), html);
    });
  },
};

const code = {
  ...common,
  entryPoints: [join(here, 'src', 'code.ts')],
  outfile: join(out, 'code.js'),
};
const ui = {
  ...common,
  entryPoints: [join(here, 'src', 'ui.ts')],
  write: false,
  plugins: [writeUi],
};

if (process.argv.includes('--watch')) {
  await (await context(code)).watch();
  await (await context(ui)).watch();
  console.log('Watching the FigJam plugin…');
} else {
  await Promise.all([build(code), build(ui)]);
  console.log(
    `Built the FigJam plugin${release ? ' (release: Resigna only)' : ''} into integrations/figjam/dist`,
  );
}
