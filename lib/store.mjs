import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KINDS = ['experience', 'industry', 'jd', 'guide', 'other'];
export const PLATFORMS = ['bilibili', 'xiaohongshu', 'zhihu', 'wechat', 'youtube', 'other'];

const FIELD_WEIGHTS = {
  title: 6,
  skills: 4,
  roles: 4,
  companies: 3,
  summary: 3,
  points: 3,
  kind: 2,
  author: 1,
  platform: 1,
};

// The records live inside this plugin's own folder: <project>/知识库/职业.
// Resolving from this module keeps the library fixed no matter which directory
// a session is opened in. Moving the project folder only needs the DSH
// registration path updated (see README); nothing here has to change.
export const KB_DIR = ['知识库', '职业'];
export const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));

export function dataPaths(base = PROJECT_ROOT) {
  const dir = join(base, ...KB_DIR);
  return { dir, jsonl: join(dir, 'items.jsonl'), index: join(dir, 'INDEX.md') };
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function list(value) {
  return Array.isArray(value) ? value.map(text).filter(Boolean) : [];
}

export async function readItems(base = PROJECT_ROOT) {
  const { jsonl } = dataPaths(base);
  let raw;
  try {
    raw = await readFile(jsonl, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const items = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && text(parsed.id)) items.push(parsed);
    } catch {
      // A damaged line must not make the whole library unreadable.
    }
  }
  return items;
}

function normalize(record, now) {
  const item = {
    id: text(record.id),
    title: text(record.title),
    platform: text(record.platform) || 'other',
    url: text(record.url),
    author: text(record.author),
    published: text(record.published),
    kind: KINDS.includes(text(record.kind)) ? text(record.kind) : 'other',
    roles: list(record.roles),
    skills: list(record.skills),
    companies: list(record.companies),
    summary: text(record.summary),
    points: Array.isArray(record.points)
      ? record.points
          .filter((point) => point && text(point.text))
          .map((point) => ({ t: Number.isFinite(point.t) ? point.t : null, text: text(point.text) }))
      : [],
    confidence: ['author-claim', 'verifiable', 'mixed', 'unknown'].includes(text(record.confidence))
      ? text(record.confidence)
      : 'unknown',
    sources: list(record.sources),
    collected_at: text(record.collected_at) || now,
    updated_at: now,
  };
  if (Number.isFinite(record.duration_seconds)) item.duration_seconds = Math.round(record.duration_seconds);
  return item;
}

function providedKeys(record) {
  const keys = new Set();
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    keys.add(key);
  }
  return keys;
}

function merge(previous, next, keys) {
  const merged = { ...previous };
  for (const key of keys) {
    if (key === 'collected_at' || key === 'updated_at') continue;
    if (next[key] === undefined) continue;
    merged[key] = next[key];
  }
  merged.updated_at = next.updated_at;
  return merged;
}

async function writeAll(base, items) {
  const { dir, jsonl, index } = dataPaths(base);
  await mkdir(dir, { recursive: true });
  const body = items.map((item) => JSON.stringify(item)).join('\n') + (items.length ? '\n' : '');
  const temporary = `${jsonl}.tmp`;
  await writeFile(temporary, body, 'utf8');
  await rename(temporary, jsonl);
  await writeFile(index, renderIndex(items), 'utf8');
}

function renderIndex(items) {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const header = [
    '# 物流求职知识库',
    '',
    `共 ${items.length} 条 · 更新于 ${stamp}`,
    '',
    '| # | 标题 | 类别 | 平台 | 收集时间 |',
    '| --- | --- | --- | --- | --- |',
  ];
  const rows = items.map((item, i) => {
    const title = item.url ? `[${item.title || item.id}](${item.url})` : item.title || item.id;
    return `| ${i + 1} | ${title} | ${item.kind} | ${item.platform} | ${item.collected_at} |`;
  });
  return [...header, ...rows, ''].join('\n');
}

export async function upsertItem(record, base = PROJECT_ROOT) {
  const now = new Date().toISOString().slice(0, 10);
  const next = normalize(record, now);
  if (!next.id) throw new Error('id is required');
  if (!next.title) throw new Error('title is required');
  const items = await readItems(base);
  const at = items.findIndex((item) => item.id === next.id);
  let status;
  if (at >= 0) {
    items[at] = merge(items[at], next, providedKeys(record));
    status = 'updated';
  } else {
    items.push(next);
    status = 'added';
  }
  await writeAll(base, items);
  return { status, id: next.id, total: items.length, storage: dataPaths(base).jsonl };
}

function tokenize(query) {
  const cleaned = text(query).toLowerCase().replace(/[\s,，。.;；:：!?！？、/\\|()[\]{}"'“”‘’]+/g, ' ').trim();
  if (!cleaned) return [];
  const terms = new Set();
  for (const word of cleaned.split(' ')) {
    if (!word) continue;
    terms.add(word);
    if (/[\u4e00-\u9fff]/.test(word) && word.length > 2) {
      for (let i = 0; i < word.length - 1; i += 1) terms.add(word.slice(i, i + 2));
    }
  }
  return [...terms].filter((term) => term.length > 1 || /[a-z0-9]/i.test(term));
}

function fieldTexts(item) {
  const texts = {
    title: item.title,
    summary: item.summary,
    points: (item.points || []).map((point) => point.text).join(' '),
    roles: (item.roles || []).join(' '),
    skills: (item.skills || []).join(' '),
    companies: (item.companies || []).join(' '),
    kind: item.kind,
    author: item.author,
    platform: item.platform,
  };
  for (const key of Object.keys(texts)) texts[key] = String(texts[key] || '').toLowerCase();
  return texts;
}

function snippetsFor(item, terms) {
  const snippets = [];
  for (const point of item.points || []) {
    const lowered = point.text.toLowerCase();
    if (!terms.some((term) => lowered.includes(term))) continue;
    const whole = Math.floor(point.t);
    const stamp =
      typeof point.t === 'number'
        ? `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`
        : '';
    snippets.push(stamp ? `[${stamp}] ${point.text}` : point.text);
    if (snippets.length >= 3) break;
  }
  if (snippets.length < 3 && item.summary && terms.some((term) => item.summary.toLowerCase().includes(term))) {
    snippets.push(`[摘要] ${item.summary}`);
  }
  return snippets.slice(0, 3);
}

export async function searchItems(options = {}, base = PROJECT_ROOT) {
  const limit = Number.isFinite(options.limit) ? Math.max(1, Math.min(20, options.limit)) : 8;
  const items = await readItems(base);
  const terms = tokenize(options.query);
  const kind = text(options.kind);
  const role = text(options.role);
  const filtered = items.filter(
    (item) => (!kind || item.kind === kind) && (!role || (item.roles || []).some((value) => value.includes(role))),
  );
  if (!terms.length) {
    return {
      query: '',
      total: filtered.length,
      returned: Math.min(limit, filtered.length),
      results: filtered.slice(-limit).map((item) => ({ ...brief(item), score: 0, snippets: [] })),
    };
  }
  const scored = [];
  for (const item of filtered) {
    const texts = fieldTexts(item);
    let score = 0;
    for (const term of terms) {
      for (const [field, body] of Object.entries(texts)) {
        if (!body.includes(term)) continue;
        const occurrences = body.split(term).length - 1;
        score += occurrences * FIELD_WEIGHTS[field] * (term.length > 1 ? 1 : 0.4);
      }
    }
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return {
    query: text(options.query),
    total: scored.length,
    returned: Math.min(limit, scored.length),
    results: scored.slice(0, limit).map(({ item, score }) => ({
      ...brief(item),
      score: Math.round(score * 10) / 10,
      snippets: snippetsFor(item, terms),
    })),
  };
}

function brief(item) {
  return {
    id: item.id,
    title: item.title,
    platform: item.platform,
    kind: item.kind,
    url: item.url,
    author: item.author,
    published: item.published,
    collected_at: item.collected_at,
    confidence: item.confidence,
    roles: item.roles,
    skills: item.skills,
    summary: item.summary,
  };
}

function top(counts, count = 8) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([value, n]) => ({ value, n }));
}

export async function statsOf(base = PROJECT_ROOT) {
  const items = await readItems(base);
  const byKind = {};
  const byPlatform = {};
  const roles = {};
  const skills = {};
  for (const item of items) {
    byKind[item.kind] = (byKind[item.kind] || 0) + 1;
    byPlatform[item.platform] = (byPlatform[item.platform] || 0) + 1;
    for (const role of item.roles || []) roles[role] = (roles[role] || 0) + 1;
    for (const skill of item.skills || []) skills[skill] = (skills[skill] || 0) + 1;
  }
  const collected = items.map((item) => item.collected_at).filter(Boolean).sort();
  const paths = dataPaths(base);
  return {
    total: items.length,
    by_kind: byKind,
    by_platform: byPlatform,
    top_roles: top(roles),
    top_skills: top(skills),
    first_collected_at: collected[0] || null,
    latest_collected_at: collected[collected.length - 1] || null,
    storage: { items: paths.jsonl, index: paths.index },
  };
}
