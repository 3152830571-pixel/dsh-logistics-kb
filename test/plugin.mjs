// Exercise apply(ctx) against a minimal DSH-compatible context, isolated from user records.
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const base = await mkdtemp(join(tmpdir(), 'dsh-kb-plugin-'));
try {
  await mkdir(join(base, 'lib'));
  for (const file of ['package.json', 'index.js', 'lib/store.mjs']) {
    await copyFile(new URL('../' + file, import.meta.url), join(base, file));
  }
  const plugin = await import(pathToFileURL(join(base, 'index.js')).href);
  const tools = new Map();
  let usage;
  plugin.apply({
    tools: {
      register(tool) {
        assert.ok(!tools.has(tool.name));
        tools.set(tool.name, tool);
      },
    },
    inject(dependencies, install) {
      assert.deepEqual(dependencies, ['systemPrompt']);
      install({ systemPrompt: { section(value) { usage = value; } } });
    },
  });
  assert.equal(plugin.name, 'logistics-kb');
  assert.deepEqual(plugin.inject, ['tools']);
  assert.deepEqual([...tools.keys()].sort(), ['kb_add', 'kb_search', 'kb_stats']);
  for (const name of tools.keys()) assert.ok(usage.text.includes(name));
  const add = tools.get('kb_add');
  const search = tools.get('kb_search');
  const stats = tools.get('kb_stats');
  assert.equal(add.isConcurrencySafe(), false);
  assert.equal(search.isConcurrencySafe(), true);
  assert.equal(stats.isConcurrencySafe(), true);
  assert.equal((await stats.execute({})).total, 0);
  const [record] = JSON.parse(await readFile(new URL('../examples/records.json', import.meta.url), 'utf8'));
  assert.equal((await add.execute(record)).status, 'added');
  assert.equal((await add.execute(record)).status, 'updated');
  const result = await search.execute({ query: 'JD 内容' });
  assert.equal(result.returned, 1);
  assert.equal(result.results[0].url, record.url);
  assert.match(result.results[0].snippets[0], /\[03:20\]/);
  const [rendered] = search.output.render({}, result);
  assert.equal(rendered.type, 'text');
  assert.deepEqual(JSON.parse(rendered.text), result);
  const summary = await stats.execute({});
  assert.equal(summary.total, 1);
  assert.equal(summary.storage.items, join(base, '知识库', '职业', 'items.jsonl'));
  console.log('plugin registration and tool calls (mock DSH): ok');
} finally {
  await rm(base, { recursive: true, force: true });
}
