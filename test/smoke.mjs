import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dataPaths, readItems, searchItems, statsOf, upsertItem } from '../lib/store.mjs';

const [video, article] = JSON.parse(
  await readFile(new URL('../examples/records.json', import.meta.url), 'utf8'),
);
const base = await mkdtemp(join(tmpdir(), 'kb-smoke-'));
try {
  assert.deepEqual(await readItems(base), []);
  const first = await upsertItem(video, base);
  assert.equal(first.status, 'added');
  assert.equal(first.total, 1);
  assert.equal((await upsertItem(article, base)).total, 2);

  const skills = [...video.skills, '实习渠道'];
  const merged = await upsertItem({
    id: video.id, title: video.title, skills, summary: ' ', points: [],
  }, base);
  assert.equal(merged.status, 'updated');
  assert.equal(merged.total, 2);
  const stored = (await readItems(base)).find((item) => item.id === video.id);
  assert.deepEqual(stored.skills, skills);
  assert.equal(stored.kind, 'experience', 'omitted fields must be preserved');
  assert.equal(stored.summary, video.summary);
  assert.equal(stored.collected_at, video.collected_at);
  assert.equal(stored.duration_seconds, 334);
  assert.deepEqual(stored.points, video.points);

  const hit = await searchItems({ query: '供应链计划 区别' }, base);
  assert.equal(hit.total, 2);
  assert.equal(hit.results[0].id, article.id);
  assert.ok(hit.results[0].snippets.length > 0);
  const pointHit = await searchItems({ query: 'JD 内容' }, base);
  assert.equal(pointHit.results[0].id, video.id);
  assert.match(pointHit.results[0].snippets[0], /\[03:20\]/);
  assert.equal((await searchItems({ query: '计划', role: '生产计划' }, base)).total, 1);
  assert.equal((await searchItems({ kind: 'experience' }, base)).total, 1);
  assert.equal((await searchItems({ query: '无关词汇' }, base)).total, 0);
  assert.equal((await searchItems({ limit: 1 }, base)).returned, 1);

  const stats = await statsOf(base);
  assert.equal(stats.total, 2);
  assert.equal(stats.by_kind.experience, 1);
  assert.equal(stats.by_kind.industry, 1);
  assert.equal(stats.top_roles[0].n, 1);
  assert.equal(stats.storage.items, join(base, '知识库', '职业', 'items.jsonl'));
  const indexText = await readFile(dataPaths(base).index, 'utf8');
  assert.match(indexText, /共 2 条/);
  assert.ok(indexText.includes(article.title));
  assert.ok(indexText.includes(video.url));
  await assert.rejects(upsertItem({ title: '缺少编号' }, base), /id is required/);
  await assert.rejects(upsertItem({ id: 'no-title' }, base), /title is required/);
  console.log('store smoke test: ok');
} finally {
  await rm(base, { recursive: true, force: true });
}
