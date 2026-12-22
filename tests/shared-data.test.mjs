import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const session=(await readFile(new URL('../src/JsonSaveSession.mjs',import.meta.url),'utf8')).replace(/\nexport \{ JsonSaveSession \};\s*$/, '\n');
const task=session+await readFile(new URL('../src/SharedData.js',import.meta.url),'utf8');
function setup({atomic=true}={}) {
  const files=new Map([['10.File/01.중요/01.플러그인 데이터/task.json','{"count":1}']]), dirs=new Set(['10.File/01.중요/01.플러그인 데이터']);
  const events={},commands=[],notices=[];let interval,stop;
  const adapter={read:async p=>{if(!files.has(p))throw Error('missing');return files.get(p);},write:async(p,t)=>files.set(p,t),exists:async p=>files.has(p)||dirs.has(p),mkdir:async p=>dirs.add(p),list:async p=>({files:[...files.keys()].filter(f=>f.startsWith(p+'/')),folders:[]}),remove:async p=>files.delete(p)};
  const vault={adapter,getAbstractFileByPath:p=>({path:p})};
  if(atomic)vault.process=async(file,fn)=>files.set(file.path,fn(files.get(file.path)));
  const context={console,setTimeout,clearTimeout,window:{setInterval:fn=>{interval=fn;return 1;}},document:{hidden:false}};
  const {Store,reconcile}=vm.runInNewContext(task+'\n({Store:MyWorldSharedData,reconcile:reconcileMyWorldData})',context);
  const app={vault},store=new Store(app,'task');
  const plugin={registerInterval(){},registerDomEvent(target,name,fn){events[name]=fn;},register(fn){stop=fn;},addCommand(c){commands.push(c);}};
  return {files,app,store,Store,reconcile,plugin,events,commands,notices,stop:()=>stop(),poll:async()=>{interval();await new Promise(r=>setTimeout(r,0));}};
}
for (const atomic of [true,false]) test('nested key reordering permits edits, reordered arrays conflict, atomic='+atomic, async()=>{
  const x=setup({atomic}), path=x.store.path;
  x.files.set(path,'{"rows":[{"b":2,"a":1},3],"count":1}');
  const local=await x.store.load();
  x.files.set(path,'{"count":1,"rows":[{"a":1,"b":2},3]}');
  local.count=2;
  await x.store.save(local);
  assert.equal(JSON.parse(x.files.get(path)).count,2);
  assert.equal(x.files.size,1);
  const changed='{"count":2,"rows":[3,{"a":1,"b":2}]}';
  x.files.set(path,changed);
  local.count=3;
  await assert.rejects(x.store.save(local),error=>!!error.recoveryPath);
  assert.equal(x.files.get(path),changed);
});
test('loads shared file and never falls back to old private data',async()=>{const x=setup();assert.equal((await x.store.load()).count,1);x.files.delete(x.store.path);await assert.rejects(x.store.load(),/missing/);});
for(const atomic of [true,false])test('stale device cannot overwrite remote data; recoverable local snapshot, atomic='+atomic,async()=>{
  const x=setup({atomic});await x.store.load();x.files.set(x.store.path,'{"count":2}');
  await assert.rejects(x.store.save({count:3}),e=>!!e.recoveryPath);
  assert.equal(JSON.parse(x.files.get(x.store.path)).count,2);
  const backups=[...x.files.entries()].filter(([p])=>p.includes('데이터충돌'));
  assert.equal(backups.length,1);assert.equal(JSON.parse(backups[0][1]).count,3);
});
test('format-only changes are accepted; writes have a consistent final newline',async()=>{const x=setup();await x.store.load();x.files.set(x.store.path,'{\n "count": 1\n}\n');await x.store.save({count:2});assert.equal(JSON.parse(x.files.get(x.store.path)).count,2);assert(x.files.get(x.store.path).endsWith('\n'));});
test('serial writes and a failed write leave subsequent work usable',async()=>{const x=setup();await x.store.load();await Promise.all([x.store.save({count:2}),x.store.save({count:3})]);assert.equal(JSON.parse(x.files.get(x.store.path)).count,3);x.files.set(x.store.path,'bad');await assert.rejects(x.store.save({count:4}));x.files.set(x.store.path,'{"count":3}');await x.store.save({count:5});});
test('read failure or invalid JSON does not reset shared data',async()=>{const x=setup();await x.store.load();x.files.set(x.store.path,'broken');await assert.rejects(x.store.save({count:9}));assert.equal(x.files.get(x.store.path),'broken');});
test('clean device refreshes external data and saves against the new version',async()=>{const x=setup();let local=await x.store.load();x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},notice:m=>x.notices.push(m)});x.files.set(x.store.path,'{"count":2}');await x.poll();assert.equal(local.count,2);await x.store.save({count:3});assert.equal(JSON.parse(x.files.get(x.store.path)).count,3);});
test('unsaved edits stay intact until explicit backup and reload',async()=>{const x=setup();let local=await x.store.load();x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},notice:m=>x.notices.push(m)});local.count=9;x.files.set(x.store.path,'{"count":2}');await x.poll();assert.equal(local.count,9);assert.equal(x.notices.length,1);await x.poll();assert.equal(x.notices.length,1);await x.commands[0].callback();assert.equal(local.count,2);assert([...x.files.entries()].some(([p,t])=>p.includes('데이터충돌')&&JSON.parse(t).count===9));});
test('busy RPG or an open editor defers automatic and explicit reload',async()=>{const x=setup();let local=await x.store.load(),busy=true;x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},canApply:()=>!busy,notice:m=>x.notices.push(m)});x.files.set(x.store.path,'{"count":2}');await x.poll();await x.commands[0].callback();assert.equal(local.count,1);busy=false;await x.poll();assert.equal(local.count,2);});
test('refresh preserves references retained by engines and views',()=>{const x=setup(),value={items:[{n:1},{n:2}],settings:{a:1,b:2}},items=value.items,first=items[0],settings=value.settings;x.reconcile(value,{items:[{n:3}],settings:{a:4}});assert.equal(value.items,items);assert.equal(items[0],first);assert.equal(items.length,1);assert.equal(value.settings,settings);assert.equal(settings.b,undefined);assert.equal(first.n,3);});

test('conflict copies reuse a pending snapshot and keep only 5 verified incidents',async()=>{
 const x=setup();await x.store.load();
 for(let i=0;i<25;i++){x.store.conflictCopy=null;await x.store.preserve({count:i+10});}
 assert.equal([...x.files.keys()].filter(p=>p.includes('데이터충돌')).length,5);
 const before=x.files.size;await x.store.preserve({count:99});await x.store.preserve({count:100});assert.equal(x.files.size,before);
 x.store.conflictCopy=null;await x.store.preserve({count:100});assert.equal(x.files.size,before);
});
test('busy but unchanged local data does not create a backup',async()=>{
 const x=setup();let local=await x.store.load();x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},canApply:()=>false,notice:()=>{}});
 x.files.set(x.store.path,'{"count":2}');await x.poll();assert.equal([...x.files.keys()].filter(p=>p.includes('데이터충돌')).length,0);
});
test('failed backup write never prunes previous recovery snapshots',async()=>{
 const x=setup();await x.store.load();await x.store.preserve({count:10});x.store.conflictCopy=null;
 x.app.vault.adapter.write=async()=>{throw Error('disk');};await assert.rejects(x.store.preserve({count:11}),/disk/);
 assert.equal([...x.files.keys()].filter(p=>p.includes('데이터충돌')).length,1);
});

test('an identical external result acknowledges a local edit without a conflict copy',async()=>{const x=setup();let local=await x.store.load();x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},notice:m=>x.notices.push(m)});local.count=2;x.files.set(x.store.path,'{"count":2}');await x.poll();assert.equal(x.store.base,'{"count":2}');assert.equal(x.notices.length,0);assert.equal([...x.files.keys()].filter(p=>p.includes('데이터충돌')).length,0);});

test('a queued stale save cannot overwrite a remote update applied just ahead of it',async()=>{
 const x=setup();let local=await x.store.load();x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},notice:()=>{}});
 x.files.set(x.store.path,'{"count":2}');const polling=x.poll();const stale=x.store.save({count:1});
 await assert.rejects(stale,/다른 기기|이전 저장/);await polling;assert.equal(JSON.parse(x.files.get(x.store.path)).count,2);assert.equal(local.count,2);assert.equal([...x.files.keys()].filter(p=>p.includes('데이터충돌')).length,0);
});

test('RPG rejects structurally corrupted data instead of substituting a default game',async()=>{const x=setup(),store=new x.Store(x.app,'rpg');for(const value of [{settings:{},gameState:[]},{settings:[],gameState:{}},{settings:{},gameState:{character:null}},{settings:{},gameState:{pomodoro:[]}},{settings:{},gameState:{timerSettlements:[]}}]){x.files.set(store.path,JSON.stringify(value));await assert.rejects(store.load(),/형식 오류/);}});

for(const replacement of ['broken', '{"count":99}', null])test('revalidates a cached conflict backup: '+replacement,async()=>{
 const x=setup();await x.store.load();const path=await x.store.preserve({count:2});
 if(replacement===null)x.files.delete(path);else x.files.set(path,replacement);
 const verified=await x.store.preserve({count:2});
 if(replacement!==null)assert.equal(x.files.get(path),replacement);
 assert.equal(JSON.parse(x.files.get(verified)).count,2);
});
test('failed repair of a corrupted cached backup reports failure',async()=>{
 const x=setup();await x.store.load();const path=await x.store.preserve({count:2});x.files.set(path,'broken');
 x.app.vault.adapter.write=async()=>{throw Error('disk');};
 await assert.rejects(x.store.preserve({count:2}),/disk/);
});
for(const manual of [false,true])for(const fails of [false,true])test(`unload cancels in-flight reload: manual=${manual} fails=${fails}`,async()=>{
 const x=setup();let local=await x.store.load(),applied=0,release,entered;
 x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;applied++;},notice:m=>x.notices.push(m)});
 x.files.set(x.store.path,'{"count":2}');
 const began=new Promise(r=>entered=r),gate=new Promise(r=>release=r);
 x.app.vault.adapter.read=async()=>{entered();await gate;if(fails)throw Error('disk');return '{"count":2}';};
 const pending=manual?x.commands[0].callback():x.poll();await began;x.stop();release();await pending;await x.store.queue;
 assert.equal(applied,0);assert.equal(local.count,1);assert.equal(x.store.base,'{"count":1}');assert.equal(x.notices.length,0);
});

for (const order of ['poll first', 'retry first', 'external edit']) {
  test('a reverted setting is a new edit after an unconfirmed write: '+order, async()=>{
    const x=setup();
    let local=await x.store.load();
    x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},notice:m=>x.notices.push(m)});
    const process = x.app.vault.process;
    const read = x.app.vault.adapter.read;
    let failConfirmation=false;
    x.app.vault.process = async(...args)=>{await process(...args);failConfirmation=true;};
    x.app.vault.adapter.read = async path=>{
      if(path===x.store.path && failConfirmation){failConfirmation=false;throw Error('read failed');}
      return read(path);
    };
    local.count=2;
    await assert.rejects(x.store.save(local), /read failed/);
    x.app.vault.process=process;
    local.count=1;
    const reverted=x.store.recordEdit(local);
    assert.equal(reverted.revision,2);
    if(order==='external edit')x.files.set(x.store.path,'{"count":3}');
    if(order==='retry first')await x.store.save(local);
    await x.poll();
    assert.equal(local.count,1);
    if(order==='external edit'){
      await assert.rejects(x.store.save(local),e=>JSON.parse(x.files.get(e.recoveryPath)).count===1);
      assert.equal(JSON.parse(x.files.get(x.store.path)).count,3);
      assert(x.store.dirty);
    } else {
      if(order==='poll first')assert(x.store.dirty);
      await x.store.save(local);
      assert.equal(JSON.parse(x.files.get(x.store.path)).count,1);
      assert.equal(x.store.confirmedRevision,reverted.revision);
      assert(!x.store.dirty);
    }
  });
}

test('manual reload guards later edits even if their value returns to the initial snapshot', async()=>{
  const x=setup();
  let local=await x.store.load();
  x.store.watch(x.plugin,{snapshot:()=>local,apply:v=>{local=v;},notice:m=>x.notices.push(m)});
  let entered, release;
  const started = new Promise(resolve=>{entered=resolve;});
  const gate = new Promise(resolve=>{release=resolve;});
  const read=x.app.vault.adapter.read;
  let first=true;
  x.app.vault.adapter.read=async p=>{
    if(p===x.store.path && first){first=false;entered();await gate;}
    return read(p);
  };
  x.files.set(x.store.path,'{"count":3}');
  const reload=x.commands[0].callback();
  await started;
  local.count=2;x.store.recordEdit(local);
  local.count=1;x.store.recordEdit(local);
  release();
  await reload;
  assert.equal(local.count,1);
  assert(x.store.dirty);
  assert.equal(JSON.parse(x.files.get(x.store.path)).count,3);
  assert([...x.files].some(([p,t])=>p!==x.store.path && JSON.parse(t).count===1));
});

for (const atomic of [true, false]) for (const outcome of ['write then error', 'external edit']) {
  test('retry after a writer reports an error: '+atomic+' '+outcome, async()=>{
    const x=setup({atomic});
    await x.store.load();
    const target=atomic?x.app.vault:x.app.vault.adapter;
    const method=atomic?'process':'write',write=target[method];
    target[method]=async (...args)=>{
      await write(...args);
      target[method]=write;
      if(outcome==='external edit')x.files.set(x.store.path,'{"count":80}');
      throw Error('I/O after write');
    };
    await assert.rejects(x.store.save({count:70}), /I\/O after write/);
    if(outcome==='external edit'){
      await assert.rejects(x.store.save({count:1}),e=>JSON.parse(x.files.get(e.recoveryPath)).count===1);
      assert.equal(JSON.parse(x.files.get(x.store.path)).count,80);
    } else {
      await x.store.save({count:1});
      assert.equal(JSON.parse(x.files.get(x.store.path)).count,1);
      assert(!x.store.dirty);
    }
  });
}
