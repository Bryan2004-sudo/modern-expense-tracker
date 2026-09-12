/* Copy assets from installed, pinned dependencies. No network request and no
 * image data are handled by this script. Run before web dev/build/deployment. */
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const web = path.resolve(__dirname, '../apps/web');
const load = createRequire(path.join(web, 'package.json'));
const out = path.join(web, 'public/ocr');
function copy(source, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  if (
    !fs.existsSync(destination) ||
    fs.statSync(source).size !== fs.statSync(destination).size ||
    !fs.readFileSync(source).equals(fs.readFileSync(destination))
  )
    fs.copyFileSync(source, destination);
}
try {
  const tesseract = path.dirname(load.resolve('tesseract.js/package.json'));
  const core = path.dirname(load.resolve('tesseract.js-core/package.json'));
  const language = path.dirname(load.resolve('@tesseract.js-data/eng/package.json'));
  copy(path.join(tesseract, 'dist/worker.min.js'), path.join(out, 'worker.min.js'));
  for (const file of fs.readdirSync(core))
    if (/^tesseract-core.*\.(js|wasm)$/.test(file))
      copy(path.join(core, file), path.join(out, 'core', file));
  copy(
    path.join(language, '4.0.0_best_int/eng.traineddata.gz'),
    path.join(out, 'lang/eng.traineddata.gz'),
  );
  for (const [name, dir] of [
    ['tesseract', tesseract],
    ['core', core],
    ['english-data', language],
  ]) {
    const license = fs.readdirSync(dir).find((file) => /^licen[cs]e(?:\..*)?$/i.test(file));
    if (license) copy(path.join(dir, license), path.join(out, `${name}-LICENSE.txt`));
  }
  console.log('Receipt OCR assets prepared locally. Images will not be uploaded.');
} catch (error) {
  console.error(
    'OCR assets could not be prepared. Run pnpm install --no-frozen-lockfile, then pnpm prepare:ocr.',
  );
  console.error(error instanceof Error ? error.message : 'Missing OCR dependency.');
  process.exitCode = 1;
}
