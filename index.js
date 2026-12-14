import { dataPaths, searchItems, statsOf, upsertItem } from './lib/store.mjs';

// Records live inside this plugin's own folder: <project>/知识库/职业.
export const name = 'logistics-kb';
export const inject = ['tools'];

function renderJson(_args, value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }];
}

const USAGE = [
  `A local logistics/supply-chain job-hunting library lives inside this plugin's own folder, not in the session workspace: ${dataPaths().jsonl}.`,
  'When the user gives a link or asks to collect material: read it first (video_vision for videos), then call kb_add once per item with only what the frames, captions, or transcript actually show; omit unknown fields instead of guessing.',
  'Before answering any question about collected material, call kb_search and answer from its results, naming each item id and linking its url. Separate the author\'s personal experience from verifiable facts, and say so when the library holds too little to answer.',
  'Call kb_stats when the user asks what is in the library.',
].join(' ');

export function apply(ctx) {
  ctx.tools.register({
    name: 'kb_add',
    description:
      `Add or update one record in the local logistics job-hunting knowledge base that ships with this plugin (${dataPaths().jsonl}). Call it once per item after you have actually read the material. Re-adding an existing id merges the new fields instead of duplicating the item. Fields you did not observe must be omitted, never invented.`,
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Stable identifier: a Bilibili BV id (BV1xx...) for Bilibili, otherwise the normalized URL. Reusing an id updates that item.',
        },
        title: { type: 'string', description: 'Title as published; keep the original wording.' },
        platform: { type: 'string', enum: ['bilibili', 'xiaohongshu', 'zhihu', 'wechat', 'youtube', 'other'] },
        url: { type: 'string', description: 'Original link, so the user can trace the claim back.' },
        author: { type: 'string' },
        published: { type: 'string', description: 'Publication date as YYYY-MM-DD when the page states it; omit when unknown.' },
        duration_seconds: { type: 'number' },
        kind: {
          type: 'string',
          enum: ['experience', 'industry', 'jd', 'guide', 'other'],
          description: 'experience = first-hand experience shared by a person; industry = industry or market analysis; jd = a job posting or role requirements; guide = a how-to method; other = unclear.',
        },
        roles: { type: 'array', items: { type: 'string' }, description: 'Job directions named in the material, for example 供应链计划, 生产计划, 物流管理.' },
        skills: { type: 'array', items: { type: 'string' }, description: 'Skills, tools, or certificates the material names.' },
        companies: { type: 'array', items: { type: 'string' }, description: 'Companies or industries the material names.' },
        summary: { type: 'string', description: 'Three to five sentences in the material language, covering only what the material says.' },
        points: {
          type: 'array',
          description: 'Key claims, each with the second where it appears so the user can check it.',
          items: {
            type: 'object',
            properties: { t: { type: 'number', description: 'Timestamp in seconds.' }, text: { type: 'string' } },
            required: ['text'],
            additionalProperties: false,
          },
        },
        confidence: {
          type: 'string',
          enum: ['author-claim', 'verifiable', 'mixed', 'unknown'],
          description: 'author-claim = the author\'s own experience or opinion; verifiable = checkable facts such as a posting or official notice; mixed = both; unknown = cannot tell.',
        },
        sources: {
          type: 'array',
          items: { type: 'string' },
          description: 'What you actually read: frames, captions, transcript, article text. Leave empty when only the title was available.',
        },
        collected_at: { type: 'string', description: 'YYYY-MM-DD of collection; defaults to today.' },
      },
      required: ['id', 'title'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: renderJson },
    isConcurrencySafe: () => false,
    async execute(args) {
      return upsertItem(args);
    },
  });

  ctx.tools.register({
    name: 'kb_search',
    description:
      'Search the local logistics knowledge base by keyword, role, category, or skill. Chinese queries are matched on words and character pairs across titles, summaries, key points, roles, and skills. Results carry the item id, original link, and matching excerpts with timestamps; answer from them and cite the id.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What to look for. Leave empty to list the most recently collected items.' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum results; defaults to 8.' },
        kind: { type: 'string', enum: ['experience', 'industry', 'jd', 'guide', 'other'], description: 'Restrict to one category.' },
        role: { type: 'string', description: 'Restrict to items whose roles contain this text, for example 生产计划.' },
      },
      required: [],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: renderJson },
    isConcurrencySafe: () => true,
    async execute(args) {
      return searchItems(args);
    },
  });

  ctx.tools.register({
    name: 'kb_stats',
    description:
      'Report the size of the local logistics knowledge base: item count, categories, platforms, most frequent roles and skills, collection dates, and the storage paths.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: { schema: { type: 'object', additionalProperties: true }, render: renderJson },
    isConcurrencySafe: () => true,
    async execute() {
      return statsOf();
    },
  });

  ctx.inject(['systemPrompt'], (scope) =>
    scope.systemPrompt.section({ name: 'logistics-kb:usage', order: 7410, interpolate: false, text: USAGE }),
  );
}
