# 工具与数据格式

[返回项目首页](../README.md) · [工具定义](../index.js) · [存储与检索实现](../lib/store.mjs)

## kb_add

每次写入一条已阅读的资料。`id` 和 `title` 必填。B 站视频可用 BV 号，其他来源可用规范化 URL。稳定 ID 由调用方提供，插件不会自动识别跨平台转载。

```json
{
  "id": "https://example.org/notes/internship",
  "title": "物流实习生如何读懂岗位要求",
  "url": "https://example.org/notes/internship",
  "kind": "experience",
  "roles": ["物流管理"],
  "skills": ["JD 拆解"],
  "points": [
    {"t": 200.5, "text": "把 JD 内容拆成任务、技能和能证明经历的项目。"}
  ],
  "sources": ["frames", "transcript"],
  "confidence": "author-claim"
}
```

| 字段 | 含义与约定 |
| --- | --- |
| `platform` | `bilibili`、`xiaohongshu`、`zhihu`、`wechat`、`youtube` 或 `other` |
| `url`、`author`、`published` | 原链接、作者和资料发布日期，日期采用 YYYY-MM-DD |
| `kind` | `experience` 个人经历、`industry` 行业分析、`jd` 招聘要求、`guide` 教程、`other` 其他 |
| `roles`、`skills`、`companies` | 岗位、技能、企业或行业，均为字符串数组 |
| `duration_seconds`、`points` | 时长按秒取整。每个要点必须有 `text`，有时间依据时才填秒数 `t` |
| `summary`、`sources` | 摘要和实际读到的材料类型，如 `frames`、`captions`、`transcript`、`article text` |
| `confidence` | `author-claim` 作者陈述、`verifiable` 可核实信息、`mixed` 混合、`unknown` 未分类。标为可核实仍需检查原始来源 |
| `collected_at`、`updated_at` | 收集日期默认取 UTC 当天。更新日期由插件写入 |

当只有标题可用时，省略没有依据的要点、摘要和来源。自动转写可能误识别专有名词，引用前请复核原声。

成功后返回 `status`（`added` 或 `updated`）、`id`、`total` 和存储路径。再次提交相同 ID 时，空字符串和空数组不会清空原字段。传入非空数组会替换整组值，补充一条要点时应一起传入需要保留的要点。

## kb_search

```json
{"query": "排产", "role": "生产计划", "kind": "industry", "limit": 5}
```

- `role` 按岗位名称包含关系过滤，`kind` 精确匹配。`limit` 默认 8，范围为 1 至 20。省略关键词时，从符合条件的记录末尾取指定数量。
- 查询统一转小写，按标点和空白拆分。超过两个字符的中文词会额外提取相邻字符对。建议使用至少两个汉字，单个汉字会被过滤。
- 搜索词在字段中每出现一次就累计对应权重。标题权重为 6，技能与岗位为 4，企业、摘要与要点为 3，类别为 2，作者与平台为 1。单个英文字母或数字的权重乘以 0.4。
- 结果包含 `total`、`returned` 和 `results`。每条结果最多展示三个匹配片段，优先取原始顺序中的要点，有余位时再补充命中的摘要。只命中标题或技能时，`snippets` 可能为空。

该方法按字面匹配，可能因共享字对出现误召回。回答时保留记录 ID 和可用的原链接，区分作者观点与原始材料能证实的事实。

## kb_stats

传入 `{}`，返回记录总数、类别与平台分布、出现频次最高的八个岗位和八项技能、收集起止日期以及本地文件路径。统计结果描述已收集的资料，无法代表整个就业市场。分享结果前请移除本机路径。

## 数据维护

`items.jsonl` 每行一条 JSON 记录，`INDEX.md` 在每次写入后重建。数据路径相对于插件根目录解析。写入会重写整个文件，适合个人资料库，请避免多个进程同时写入。读取会跳过损坏的行，发现记录缺失时先备份并修复原文件，再继续写入。

`node test/check.mjs` 只读检查默认资料库并打印条数与「实习」命中数。可用 `node test/check.mjs <插件根目录>` 指向另一份数据。运行 `npm test` 和 `npm run demo` 时只使用临时数据。
