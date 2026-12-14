// No network, profile or personal library is needed for this example.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { searchItems, statsOf, upsertItem } from '../lib/store.mjs';

const entries = JSON.parse(await readFile(new URL('./records.json', import.meta.url), 'utf8'));
const base = await mkdtemp(join(tmpdir(), 'dsh-logistics-demo-'));
try {
  for (const entry of entries) await upsertItem(entry, base);
  const { total, by_kind } = await statsOf(base);
  console.log('模拟知识库', { total, by_kind });
  const query = process.argv.slice(2).join(' ') || 'JD 内容';
  const result = await searchItems({ query }, base);
  console.log('查询', query, '命中', result.total, '条');
  for (const item of result.results) {
    console.log(item.title, item.url);
    console.log(item.snippets.join('\n') || item.summary);
  }
} finally {
  await rm(base, { recursive: true, force: true });
}
