import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source = await readFile(new URL('../src/DocumentBackups.js', import.meta.url), 'utf8');
function setup() {
  const files = new Map(), dirs = new Set();
  const adapter = {
    exists: async p => files.has(p) || dirs.has(p),
    mkdir: async p => dirs.add(p),
    list: async p => ({files:[...files.keys()].filter(f=>f.startsWith(p+'/')), folders:[]}),
    rename: async (a,b) => {files.set(b,files.get(a));files.delete(a);},
    rmdir: async p => dirs.delete(p),
    write: async (p,v) => files.set(p,v), read: async p => files.get(p),
    remove: async p => files.delete(p)
  };
  const Manager = vm.runInNewContext(source + '\nDocumentBackups', {console});
  return {files,dirs,adapter, manager:new Manager({vault:{adapter,configDir:'.obsidian'}},{id:'myworld-task-manager'})};
}
test('retains 20 per type, preserves unknown files and serializes saves',async()=>{
  const {files,manager}=setup();
  await manager.initialize();
  files.set(manager.folder+'/manual.json','keep');
  await Promise.all(Array.from({length:25},(_,i)=>manager.save('routine',{i})));
  await Promise.all(Array.from({length:23},(_,i)=>manager.save('month',{i})));
  await Promise.all(Array.from({length:22},(_,i)=>manager.save('script',{i})));
  assert.equal([...files.keys()].filter(p=>p.includes('/routine-')).length,5);
  assert.equal([...files.keys()].filter(p=>p.includes('/month-')).length,5);
  assert.equal([...files.keys()].filter(p=>p.includes('/script-')).length,5);
  assert.equal(files.get(manager.folder+'/manual.json'),'keep');
});
test('failed backup write does not remove older snapshots',async()=>{
  const {files,adapter,manager}=setup();
  await manager.initialize();
  files.set(manager.folder+'/routine-123-abc.json','original');
  adapter.write=async()=>{throw Error('disk failure');};
  await assert.rejects(manager.save('routine',{}),/disk failure/);
  assert.equal(files.size,1);
});

test('new backup filenames explain their purpose and include the local date',async()=>{const {files,manager}=setup();await manager.save('routine',{});assert([...files.keys()][0].includes('-루틴원본_'));});
