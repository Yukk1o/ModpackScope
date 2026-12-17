# 命令与检查结果

选择一份配置，按需要停在离线报告、JSON 查询或门禁。命令在引擎根目录运行，所有示例均使用仓库内的合成本地数据。

```sh
python modpackscope.py analyze --profile examples/failing.json --out out/explore
python modpackscope.py query trace demo:workbench --out out/explore/index.html
python modpackscope.py check --profile examples/minimal/profile.json --out out/base
python modpackscope.py check --profile examples/failing.json --out out/test --mode incremental --baseline out/base --baseline-run local-base
```

最后一条命令故意让木板和工作台互相依赖，预期退出码为 `5`。检查 `out/test/gate.json` 的 `blocking.dependency` 和 `blocking.target`。用 `--previous out/base --run previous-local` 可同时提供趋势对照。

| 命令 | 说明 |
| --- | --- |
| `analyze` | 生成当前分析和 HTML，不运行 CI 门禁 |
| `check` | 静态分析、严格掉落检查与门禁 |
| `query`、`mcp` | 只读查询已有报告，详见 [AI 指南](ai.md) |
| `packs`、`plugins` | [声明式包](../community/)和[受信任的 Python 插件](development.md#代码插件) |
| `python ci.py run 命令 --help` | 查看某个底层阶段，例如 `collect`、`resource_names`、`runtime_diff` 或 `cycle_gate` |

## GitHub Actions

在调用方的仓库中创建 `.github/workflows/scope.yml`。替换配置路径。接入前审阅整合包脚本和适配器，正式使用时建议把 Action 固定到已经核对过的完整提交 SHA。

```yaml
name: ModpackScope
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
jobs:
  progression:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: Yukk1o/ModpackScope@v0.1.0-alpha.1
        id: scope
        with:
          profile: my-pack/profile.json
          stage: static
          gate-mode: strict
          out: modpackscope-out
          artifact-name: progression-static
```

Action 的路径以调用方仓库为基准。`profile`、`adapter` 和 `out` 留在检出目录内，输出目录应为空或不存在。`adapter` 指向明确批准的 Python 包目录，通用示例无需填写。输出为 `steps.scope.outputs.report`、`steps.scope.outputs.gate`、`steps.scope.outputs.exit-code`。检查失败后读取它们的步骤应设 `if: always()`。`artifact-name` 留空字符串时由调用方自行决定上传范围。

要在已有基线上只拦回归，先将参考快照保存到调用方的 `ci/reference/ci_baseline.json`，然后给上面的 `with` 添加或更新这些字段。

```yaml
gate-mode: incremental
baseline: ci/reference
baseline-run: reviewed-seed
```

`baseline-run` 只是来源标识，Action 不会自动下载该运行的产物。`previous` 和 `previous-run` 记录上一次完成的运行，只影响趋势。相同工作流多次调用须分别指定输出目录和产物名。门禁失败时也保留产物，不用失败快照自动替换基线。

### 真实服务端

仅对已审阅的 `project` 使用 `stage: runtime`。在 Linux 上运行，需提供能正常启动的发布包、导出脚本和服务端配置。组织或操作者阅读并同意 [Minecraft EULA](https://aka.ms/MinecraftEULA) 后，才能在调用方设置 `eula-accepted: 'true'`。默认为关闭，`pull_request` 类事件不会启动真实服务端。

真实运行先校验发布包、准备并安装 NeoForge，再执行采集、服务端导出、对账和两张图的检查。增量基线分别放在 `ci/reference/static/ci_baseline.json`、`ci/reference/live/ci_baseline.json`。主输出路径指向 `live/`，作业状态同时受两张图和前置步骤影响。检查失败时先看 `installer.log`、`installer_check.json`、`server_errors.json` 及作业日志中最后完成的步骤。只有执行到相应阶段才有对应文件。

## 读门禁

| 返回值 | 怎么处理 |
| --- | --- |
| `0` | 当前命令成功。仅在执行了门禁，且 `gate.json` 存在、`blocked` 为 `false` 时确认该图通过 |
| `2` | 查看控制台、参数和 `mob_drops_report.md`。严格掉落检查失败可与已生成的图报告同时出现 |
| `5` | 门禁阻断。先按 `source`、`mode`、`baseline` 定位比较口径，再展开对应检查 ID |
| 其他非零值 | 排查输入、环境、采集、导出和安装异常。报告可能不完整 |

`blocking` 给出增量策略命中的分类和 ID。默认关注新增的必需依赖循环、任务回路、默认匹配冲突和不可达目标。`strictBlocks` 列出严格模式命中的活动检查。`conflictBlocks` 和 `probeFailure` 反映额外策略与探针问题。`gate.json` 的 `exitCode` 只描述该图门禁，不能覆盖前置步骤的失败。

`ci_baseline.json` 是本次候选基线，`ci_trend.md` 对照新增、保留、移出。移出某一分类不等于游戏问题已消失。静态与运行时基线必须来自相同来源和相容配置。旧基线缺少新字段时，先核对版本和证据再决定是否更新。

## 读证据

- 在 `index.html#report/cycles` 按检查 ID 展开依赖组。先确认生产配方的所有槽位、设备和可替代品，再看首件来源。查询某个物品时，原地展开不改变当前图的场景。
- `UNSCANNED` 与 `INCOMPLETE` 表示缺少覆盖。`NO_HIT` 只说明已查范围未命中。`SELF_ONLY` 不能证明第一件物品能取得。`HIT` 和 `CONDITIONAL` 仍需核对来源条件。`BLOCKED` 只适用于已测试的操作。`NOT_APPLICABLE` 用于非物品节点。
- `runtime_diff.json` 保留静态与服务端的原始差异、自动编号对齐、有效数量和样本。`graph_diff.json` 核对归一化后的输入、输出、可达阶段和任务变化。样本通过只覆盖指定的组合。
- `audit_report.json` 和 `cycle_report.json` 保存旁路、冲突、产出比例和依赖线索。共享输入的两条配方不一定在同一设备、同一状态下冲突。工具不会替你删除冲突配方。

## 本地游戏资源

在图谱中打开「游戏资源」选择实例目录、客户端或资源包。也可在导出时传入 `--game-dir`、`--client`、`--asset-index` 和可重复的 `--resource-pack`。资源只在本地用于补充物品名和图标。复杂模型、运行时渲染器及动态着色可能没有预览。多方块查看器展示按层排列的材料示意。向他人发送含本地素材的副本前，请确认可以分享其中的资源和分析数据。
