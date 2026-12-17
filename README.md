# ModpackScope

**给 Minecraft 整合包作者的配方与任务分析工具。** 从一件物品出发，沿配方、机器、任务和世界来源追到第一件原料。你可以在离线网页里展开路线，让 AI 查询同一份证据，或在 CI 中拦住新增的依赖循环。

> **实验性预览 · v0.1.0-alpha.1**
>
> - 当前平台范围仅限 Minecraft Java 1.21.1 与 NeoForge 21.1.x。
> - 仅 [UBNH](https://github.com/Yukk1o/Unbound-New-Horizons/tree/codex/recipe-graph/tools/recipe-graph) 完整验证过静态分析、真实服务端导出和双图对账。验证流程跑通，整合包仍可能触发门禁。
> - `generic` 已通过合成数据测试，尚未在第二个真实整合包上验证全流程。

## 1. 先找到卡住玩家的那一步

工作台需要四块木板。一次配方覆盖又让木板需要工作台。两条配方单独看都成立，**第一张工作台从哪来？**

![离线报告显示木板与工作台互相依赖，并列出两份配方的来源路径](docs/images/first-workbench.png)

下载并解压[预览版](https://github.com/Yukk1o/ModpackScope/releases/tag/v0.1.0-alpha.1)，在目录中用 Python 3.11 或 3.12 运行。示例只读两层数据包，无需安装游戏。

```sh
python modpackscope.py analyze --profile examples/failing.json --out out/demo
python modpackscope.py query trace demo:workbench --out out/demo/index.html
```

打开 `out/demo/index.html`，点 **依赖循环 → 木板** 查看两条配方的 ID 和来源文件。在配方图里点 `+` 原地展开上下游。换成 `examples/minimal/profile.json` 再跑一次，就能看到原木如何解开循环。

| 想弄清什么 | 去哪里看 |
| --- | --- |
| 第一件物品能从哪里获得 | 「首件来源」区分未扫描、未命中、条件来源和实测阻塞 |
| 哪个模组让玩家提前做出任务物品 | 「任务图」和「任务旁路」显示被绕过的前置与候选制作路线 |
| 相同输入会选中哪个配方，往返加工会不会增殖 | 「配方冲突」和「倍率与增殖」分别展示输入重叠、实测样本和数量依据 |
| 代码里的配方与服务器实际加载的配方有何不同 | 「配方对账」比较记录，「双图对账」比较可用路径和目标 |

报告展示扫描范围内的证据。漏扫的战利品、交易或模组交互都可能改变结论。工具不会改写游戏配方。

## 2. 接入自己的整合包

先复制整个 [examples/minimal](examples/minimal/) 目录。将 `profile.json` 的 `dataPacks` 指向含 `data/` 的目录，在 `graph.json` 填写目标与开局来源。逐层接入模组、脚本、FTB Quests 和服务端的步骤见[适配指南](docs/adapters.md)。

本地用 `analyze` 探索，用 `query` 读取 JSON，用 `mcp` 把已生成的 HTML 提供给本地 AI 客户端。**需要门禁时**，运行 `python modpackscope.py check --profile examples/minimal/profile.json`，或在已有工作流的 checkout 步骤后加入以下三行。

```yaml
- uses: Yukk1o/ModpackScope@v0.1.0-alpha.1
  with:
    profile: my-pack/profile.json
```

| Action 输入 | 必填 | 默认值与用途 |
| --- | --- | --- |
| `profile` | 是 | 调用方仓库内的配置文件路径 |
| `stage` | 否 | `static`。完整项目可选 `runtime`，在 Linux 临时服务端核对两张图 |
| `eula-accepted` | 运行时必填 | 默认 `false`。仅在已阅读并同意 [Minecraft EULA](https://aka.ms/MinecraftEULA) 后设为 `'true'` |
| `gate-mode` | 否 | `strict` 检查现存问题，`incremental` 只拦截指定回归以及独立的强制策略 |
| `baseline` / `baseline-run` | 增量时需目录 | 基线目录和可选的来源标识。静态放 `ci_baseline.json`，双图分 `static/`、`live/` |
| `previous` / `previous-run` | 否 | 上次完成的报告目录与标识，仅显示趋势 |
| `adapter` | 否 | 调用方仓库中经过审阅的 Python 适配器目录。默认使用 `generic` |
| `out` / `artifact-name` | 否 | 默认输出到 `modpackscope-out/`，上传为 `modpackscope`。同一作业重复调用需换用空目录和不同产物名 |

推荐在受信任的分支执行完整检查。[工作流示例与输入约束](docs/reference.md#github-actions)包含权限、产物保留和基线示例。

## 3. 兼容性

| 层级 | 当前范围 |
| --- | --- |
| 平台与输入 | `datapacks` 读取 1.21.1 目录中的配方和标签。`project` 读取快照与 KubeJS 7 脚本。运行时还要求带 `modrinth.index.json` 和 `overrides/mods/*.jar` 的发布包、固定 SHA-256 和配套的格式 2 导出脚本 |
| 运行环境 | 示例和 JSON 查询用 Python 3.11 / 3.12。KubeJS 沙箱与开发测试另用 Node.js 22。服务端另用 Linux、JDK 21 和 `curl`。Action 使用 Python 3.12、Node.js 22，按需安装 Temurin 21 |
| 模组版本 | 区分 **摘要匹配**、**旧快照或文件名兼容**、**版本未知或不匹配**。各扩展单独规定证据门槛。能解析 JSON 不保证特殊机器或世界来源已验证。[逐项说明](docs/adapters.md#模组版本与证据) |

## 4. 读报告和门禁

优先打开 `index.html`，双图运行再看 `live/index.html`。Action 默认在检查被拦截时仍上传可用报告。

| 产物 | 用途 |
| --- | --- |
| `gate.json` | `blocked`、`exitCode`、`mode`、`source` 给出本图结论。`blocking`、`strictBlocks`、`conflictBlocks`、`probeFailure` 列出不同来源的阻断 |
| `cycle_report.json`、`audit_report.json` | 按检查 ID 找到依赖组、配方、任务和证据 |
| `ci_baseline.json`、`ci_trend.md` | 保存当前快照，查看相对基线新增、保留和移出的项 |
| `collect_report.json`、`normalization_coverage.json` | 核对采集范围、无法解析的配方和空标签 |
| `runtime_diff.json`、`graph_diff.json` | 仅双图流程生成，区分序列化表达差异和实际可达性变化 |

`analyze` 成功返回 `0` 表示报告已生成，不签发门禁结论。`check` 返回 `5` 表示门禁拦截，返回 `2` 可能是严格掉落检查或命令参数错误，先查控制台和 `mob_drops_report.md`。缺少 `gate.json` 时不能认定门禁通过。

增量模式需要显式提供**同一整合包、同一图类型**的参考快照。优先使用同分支最近一次成功产物。首轮可使用人工审阅过的种子基线。上一次失败报告只用来看趋势。

## 5. 两张图怎样核对

```mermaid
flowchart LR
  A["JAR 和数据包"] --> B["KubeJS 沙箱"]
  B --> S["静态配方与标签"]
  A --> C["临时服务端"]
  C --> R["实际注册表与探针"]
  S --> D["按 ID 和内容对账"]
  R --> D
  S --> G["静态依赖图"]
  R --> H["运行时依赖图"]
  G --> T["比较目标、任务和首件路径"]
  H --> T
  D --> V["离线报告 · AI 查询 · CI 门禁"]
  T --> V
```

同一个槽位里的标签成员可以替代，配方的全部必需槽位、机器和结构前置都要满足。静态循环会生成服务端扫描目标。真实样本能核实特定输入与条件，未测试的路径仍保留不确定性。

## 6. 扩展、开发与自托管

[规则包和模组扩展投稿](community/) · [AI 查询与 MCP](docs/ai.md) · [开发者文档](docs/development.md) · [检查参考](docs/reference.md) · [Docker 自托管](docker-ci/) · [贡献说明](CONTRIBUTING.md)

[MIT](LICENSE) · 发行包只包含工具和示例。游戏、模组、整合包规则与运行快照由接入方提供。
