import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('editing a template after reset leaves the next reset at the factory default', async () => {
  const source = await readFile(new URL('../src/settings.js', import.meta.url), 'utf8');
  const factory = vm.runInNewContext(source + '\ncreateTaskSettings', {
    import_obsidian5: {PluginSettingTab: class {}, Modal: class {}}
  });
  const saved = {language:'en', customTemplates:{dailySchedule:'old'}};
  const loaded = factory(saved);
  loaded.customTemplates.dailySchedule = 'new';
  assert.equal(saved.customTemplates.dailySchedule, 'old');
  const reset = factory();
  reset.customTemplates.dailySchedule = 'workday';
  assert.equal(factory().customTemplates.dailySchedule, '');
  assert.equal(loaded.language, 'en');
});
