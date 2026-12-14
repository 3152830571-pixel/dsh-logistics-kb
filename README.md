# 物流求职知识库 · DeepSeek Harness 插件

看完一段求职视频，几周后只记得讲师提过「怎么拆解 JD」。用这个插件，可以在 DeepSeek Harness（DSH）里按关键词找回当时的笔记、原链接和视频时间点。

`dsh-logistics-kb` 为物流和供应链求职资料提供三个本地工具。它用 JSONL 保存记录，生成可直接阅读的 Markdown 目录，检索和统计只依赖 Node.js 内置模块。

[运行示例](#运行示例) · [接入 DSH](#接入-dsh) · [工具与数据格式](docs/DETAIL.md) · [插件入口](index.js)

## 运行示例

用 Node.js 在本地体验一次入库和检索。演示和测试已在 Node.js 24 上运行，无需安装第三方依赖、模型或 DSH。

```sh
git clone https://github.com/3152830571-pixel/dsh-logistics-kb.git
cd dsh-logistics-kb
node examples/demo.mjs "JD 内容"
```

示例将一条视频笔记和一篇文章笔记写入临时目录。查询会返回以下内容。

```text
查询 JD 内容 命中 1 条
物流实习生如何读懂岗位要求 https://example.org/notes/internship
[03:20] 把 JD 内容拆成任务、技能和能证明经历的项目。
[摘要] 讲师用一份虚构的岗位说明，演示如何整理工作内容和任职条件。
```

换成 `node examples/demo.mjs 生产计划`，可以找到文章里的岗位对比。两条[模拟记录](examples/records.json)和链接均为虚构，脚本退出时会清理临时库。

## 在 DSH 里使用

| 用户请求 | 工具 | 返回结果 |
| --- | --- | --- |
| 把刚才读过的面试经验收进知识库 | `kb_add` | 新增或更新状态、资料 ID、记录总数 |
| 找出生产计划岗位提过的排产技能，标出出处 | `kb_search` | 标题、链接、匹配片段、可用的时间戳 |
| 库里哪些岗位和技能出现得最多？ | `kb_stats` | 类别、平台、岗位与技能频次、收集日期范围 |

由 DSH 的阅读工具或用户提供原文、画面、字幕或转写内容。助手整理出结构化笔记后，每条资料调用一次 `kb_add`。插件负责保存和查找笔记，视频抽帧、语音转写、联网抓取和批量总结需要其他工具配合。

### 如何找到证据

- **保留出处。** 每条笔记可以记录原始链接、作者、信息来源和带秒数的要点。检索时，命中要点可显示为 `[分:秒]`，方便回看原文或原声。
- **按字段排序。** 搜索「生产计划」时会同时匹配完整词和相邻的两个汉字。标题、岗位、技能和正文使用不同权重，还可以按岗位与类别过滤。
- **复用已有记录。** 再次传入同一 ID 时，只用本次提供的非空字段更新原记录。原始收集日期保留，未提供的字段继续沿用。

## 接入 DSH

本项目按本地插件方式加载。下面以使用 pnpm 管理的 DSH profile 为例。

1. 将仓库克隆到可长期保留且允许写入的位置，记下仓库的绝对路径。
2. 在目标 profile 的 `package.json` 中合并下面的配置。把示例路径换成本机的仓库路径，保留已有依赖和 `bundles` 数组中的其他条目。
3. 在该 profile 目录执行 `pnpm install`，确认 `dsh-logistics-kb` 链接到仓库目录，然后重启 DSH。
4. 在新对话中询问「物流求职知识库有多少条资料？」。检查是否调用了 `kb_stats`。新安装的空库应返回 0。

```json
{
  "dependencies": {
    "dsh-logistics-kb": "link:/absolute/path/to/dsh-logistics-kb"
  },
  "dsh": {
    "profile": {
      "bundles": ["dsh-logistics-kb"]
    }
  }
}
```

项目的 `package.json` 通过 `dsh.bundle.patch` 引用 [cordis.patch.yml](cordis.patch.yml)。`private: true` 用于防止误发到 npm，代码可从本仓库直接获取。

## 本地数据与测试

首次入库会在插件目录的 `知识库/职业/` 下写入 `items.jsonl` 和 `INDEX.md`。不同会话使用同一个插件目录时共享同一份数据。备份时保留 `items.jsonl`，移动插件时同步修改 profile 的链接。个人数据目录、语音模型、视频缓存和日志都在 [.gitignore](.gitignore) 中。

```sh
npm test
```

[存储测试](test/smoke.mjs)验证新增、合并、排序、过滤、时间戳、目录和统计。[插件测试](test/plugin.mjs)在临时目录模拟 DSH 上下文，验证三个工具的注册、调用和结果渲染。实际桌面端加载还需在目标 profile 中验证。
