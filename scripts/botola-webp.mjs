import { createHash, randomUUID } from 'node:crypto';
import { access, link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const flags = process.argv.slice(2);
if (flags.some((flag) => !['--generate', '--help', '--shared'].includes(flag))) {
  throw new Error('Usage: npm run assets:botola or npm run assets:football [-- --generate]');
}
if (flags.includes('--help')) {
  console.log(
    'Run assets:botola for Botola images or assets:football for the shared crest and portrait inventory. ' +
      'Add -- --generate to generate missing sizes from the original artwork.',
  );
  process.exit(0);
}

const require = createRequire(import.meta.url);
// Next already installs Sharp for this platform. Use that pinned image codec for the asset task.
const sharp = createRequire(require.resolve('next/package.json'))('sharp');
const manifest = require('../src/lib/logos/botola-image-assets.json');
const sharedManifest = require('../src/lib/logos/football-image-assets.json');
const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const providerRoot = 'https://media.api-sports.io/football';
const icon = manifest.railBadge;
const shared = flags.includes('--shared');
const groups = shared ? [] : [{ source: join(publicDir, icon.source), outputs: [icon] }];

for (const kind of ['teams', 'players']) {
  const localCrests = shared && kind === 'teams';
  const { ids, widths } = shared
    ? sharedManifest[localCrests ? 'crests' : 'players']
    : manifest[kind];
  for (const values of [ids, widths]) {
    if (
      values.some((value) => !Number.isSafeInteger(value) || value < 1) ||
      new Set(values).size !== values.length
    ) {
      throw new Error(`Invalid or repeated values in the ${kind} WebP manifest.`);
    }
  }
  for (const id of ids) {
    groups.push({
      source: localCrests
        ? join(publicDir, 'logos', 'teams', `${id}.svg`)
        : `${providerRoot}/${kind}/${id}.png`,
      outputs: widths.map((width) => ({
        path: `/logos/${kind}/${id}-${width}.webp`,
        width,
        height: width,
      })),
    });
  }
}

async function outputMissing(path) {
  try {
    await access(join(publicDir, path));
    return false;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return true;
  }
}

async function loadSource(source) {
  if (!source.startsWith(providerRoot)) return readFile(source);

  const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${response.status} while downloading ${source}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > 2_000_000 || (await sharp(data).metadata()).format !== 'png') {
    throw new Error(`Expected a provider PNG under 2 MB from ${source}.`);
  }
  if (
    source.includes('/players/') &&
    createHash('sha256').update(data).digest('hex') ===
      '2ff7d52a628fce5d954c58480dde4e47396db4bb405b7b7d6a6567134bf86422'
  ) {
    throw new Error(`The provider returned a placeholder for ${source}.`);
  }
  return data;
}

async function generateAsset(source, { path, width, height }) {
  const data = await sharp(source)
    .resize(width, height, { fit: 'contain', background: '#0000' })
    .webp({ quality: 85 })
    .toBuffer();
  const filename = join(publicDir, path);
  const temporary = `${filename}.${randomUUID()}.tmp`;
  await mkdir(dirname(filename), { recursive: true });
  await writeFile(temporary, data, { flag: 'wx' });
  try {
    await link(temporary, filename);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  } finally {
    await unlink(temporary);
  }
}

let generated = 0;
if (flags.includes('--generate')) {
  for (const { source, outputs } of groups) {
    const missing = (
      await Promise.all(
        outputs.map(async (output) => ((await outputMissing(output.path)) ? output : null)),
      )
    ).filter(Boolean);
    if (missing.length === 0) continue;
    const data = await loadSource(source);
    await Promise.all(missing.map((output) => generateAsset(data, output)));
    generated += missing.length;
  }
}

const outputs = groups.flatMap((group) => group.outputs);
const results = await Promise.allSettled(
  outputs.map(async ({ path, width, height }) => {
    const decoder = sharp(join(publicDir, path));
    const metadata = await decoder.metadata();
    if (
      metadata.format !== 'webp' ||
      metadata.width !== width ||
      metadata.height !== height ||
      (metadata.pages ?? 1) !== 1
    ) {
      throw new Error(`${path} must be a ${width} × ${height} still WebP.`);
    }
    await decoder.raw().toBuffer();
  }),
);
let failed = 0;
results.forEach((result, index) => {
  if (result.status !== 'rejected') return;
  failed += 1;
  console.error(`${outputs[index].path}: ${result.reason.message}`);
});
if (failed) {
  console.error(`${failed} ${shared ? 'shared football' : 'Botola'} WebP checks failed.`);
  process.exitCode = 1;
} else {
  console.log(
    `Validated ${outputs.length} ${shared ? 'shared football' : 'Botola'} WebPs. Generated ${generated} missing files.`,
  );
}
