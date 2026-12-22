import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, copyFile, readFile, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, relative, sep } from 'node:path';
import { assemble, build, projectRoot, sha256 } from '../scripts/build.mjs';

const testTempDirs=[];
after(async()=>{for(const path of testTempDirs){const rel=relative(resolve(tmpdir()),resolve(path));if(rel.startsWith('..')||rel.includes(sep)||!/^life-os-(source-test|verified-build)-/.test(rel))throw Error('Unsafe test cleanup path');await rm(path,{recursive:true,force:true});}});
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'life-os-source-test-'));testTempDirs.push(root);
  await cp(join(projectRoot, 'src'), join(root, 'src'), { recursive: true });
  await copyFile(join(projectRoot, 'build-order.json'), join(root, 'build-order.json'));
  return root;
}

test('current source reproduces the installed bundle exactly', async () => {
  const result = await assemble();
  const installed = await readFile(join(projectRoot, 'main.js'));
  assert(result.bytes.equals(installed));
});

test('build works without installed main.js and reflects source edits', async () => {
  const root = await fixture();
  await assert.rejects(access(join(root, 'main.js')));
  const original = await assemble(root);
  const file = join(root, 'src/i18n.js');
  const source = await readFile(file, 'utf8');
  assert(source.includes('General Settings'));
  await writeFile(file, source.replace('General Settings', 'Source edit verification'));
  const result = await build({ root });
  const emitted = await readFile(result.output, 'utf8');
  assert(emitted.includes('Source edit verification'));
  assert.notEqual(result.sha256, original.sha256);
  assert.equal(result.matchesRecoveryBaseline, false);
});

test('isolated verification never changes the installed file', async () => {
  const before = await readFile(join(projectRoot, 'main.js'));
  const outdir = await mkdtemp(join(tmpdir(), 'life-os-verified-build-'));testTempDirs.push(outdir);
  const report = await build({ outdir, verifyInstalled: true });
  assert.equal(report.installedMatch, true);
  assert.equal(report.sha256, sha256(before));
  assert(before.equals(await readFile(join(projectRoot, 'main.js'))));
});

test('syntax errors fail before writing a bundle', async () => {
  const root = await fixture();
  await writeFile(join(root, 'src/main.js'), 'function {');
  await assert.rejects(build({ root }), SyntaxError);
  await assert.rejects(access(join(root, 'dist/main.js')));
});

test('missing sources fail rather than falling back to installed bundle', async () => {
  const root = await fixture();
  const path = join(root, 'build-order.json');
  const config = JSON.parse(await readFile(path, 'utf8'));
  config.files.push({ path: 'src/missing.js' });
  await writeFile(path, JSON.stringify(config));
  await assert.rejects(assemble(root), /ENOENT/);
});

test('duplicate source entries are rejected', async () => {
  const root = await fixture();
  const path = join(root, 'build-order.json');
  const config = JSON.parse(await readFile(path, 'utf8'));
  config.files.push(config.files[0]);
  await writeFile(path, JSON.stringify(config));
  await assert.rejects(assemble(root), /Duplicate/);
});

test('installed directory cannot be used as a build destination', async () => {
  await assert.rejects(build({ outdir: projectRoot }), /protected/);
});

test('comparison reports a mismatch when installed code differs', async () => {
  const root = await fixture();
  await writeFile(join(root, 'main.js'), 'different installed code');
  await assert.rejects(build({ root, verifyInstalled: true }), /differs/);
});
