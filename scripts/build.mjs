import { readFile, writeFile, mkdir, realpath } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function isInside(root, path) {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

// Build inputs are exclusively build-order.json and the listed source files.
// main.js is never read unless the caller explicitly requests comparison.
export async function assemble(root = projectRoot) {
  const config = JSON.parse(await readFile(resolve(root, 'build-order.json'), 'utf8'));
  if (config.formatVersion !== 1 || !Array.isArray(config.files) || !config.files.length) {
    throw new Error('Invalid build-order.json');
  }
  const sourceRoot = await realpath(resolve(root, 'src'));
  const seen = new Set();
  const chunks = [];
  for (const entry of config.files) {
    if (typeof entry.path !== 'string' || !entry.path.startsWith('src/') || (!entry.path.endsWith('.js') && entry.path !== 'src/JsonSaveSession.mjs')) {
      throw new Error('Invalid source path: ' + entry.path);
    }
    const path = await realpath(resolve(root, entry.path));
    if (!isInside(sourceRoot, path) || seen.has(path)) throw new Error('Duplicate or outside source: ' + entry.path);
    seen.add(path);
    const source = await readFile(path, 'utf8');
    if (source.startsWith('\uFEFF')) throw new Error('Remove UTF-8 BOM: ' + entry.path);
    const normalized = source.replace(/\r\n/g, '\n');
    // This module is also imported by the RPG build. Task bundles it as a script.
    const script = entry.path === 'src/JsonSaveSession.mjs'
      ? normalized.replace(/\nexport \{ JsonSaveSession \};\s*$/, '\n')
      : normalized;
    chunks.push(Buffer.from(script, 'utf8'));
  }
  const bytes = Buffer.concat(chunks);
  // Compile without running Obsidian-dependent code. No output on syntax error.
  new Script(bytes.toString('utf8'), { filename: 'myworld-task-manager/main.js' });
  return { bytes, sha256: sha256(bytes), sourceFiles: config.files.length, baseline: config.baseline };
}

export async function build({ root = projectRoot, outdir = resolve(root, 'dist'), verifyInstalled = false } = {}) {
  root = await realpath(root);
  outdir = resolve(outdir);
  await mkdir(outdir, { recursive: true });
  const outputRoot = await realpath(outdir);
  // Require a separate output directory; never overwrite the installed bundle or source.
  if (outputRoot === root || isInside(resolve(root, 'src'), outputRoot)) {
    throw new Error('Use a separate output directory; installed files and src are protected.');
  }
  const result = await assemble(root);
  let installedMatch;
  if (verifyInstalled) {
    const installed = await readFile(resolve(root, 'main.js'));
    installedMatch = result.bytes.equals(installed);
    if (!installedMatch) throw new Error(`Installed main.js differs. Built SHA-256: ${result.sha256}; installed: ${sha256(installed)}`);
  }
  const report = {
    sourceFiles: result.sourceFiles,
    bytes: result.bytes.length,
    sha256: result.sha256,
    matchesRecoveryBaseline: result.sha256 === result.baseline.sha256,
    ...(verifyInstalled ? { installedMatch } : {}),
    output: resolve(outputRoot, 'main.js')
  };
  await writeFile(report.output, result.bytes);
  await writeFile(resolve(outputRoot, 'build-report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    let outdir;
    let verifyInstalled = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--verify-installed') verifyInstalled = true;
      else if (args[i] === '--outdir' && args[i + 1]) outdir = resolve(args[++i]);
      else throw new Error('Usage: node scripts/build.mjs [--outdir DIRECTORY] [--verify-installed]');
    }
    console.log(JSON.stringify(await build({ outdir, verifyInstalled }), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
