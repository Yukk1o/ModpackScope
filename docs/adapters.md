# 适配整合包

从[第一张工作台](../examples/minimal/)开始。这个例子只需要一组可审阅的 JSON。每多接入一类输入，都先选一件已知能做的物品和一件已知缺前置的物品复核，再用这份数据设门禁。

## 先接目录数据包

复制 `examples/minimal/` 的整个目录。`profile.json` 中的路径相对该文件所在目录解析，`dataPacks` 中每个目录包含 `data/`，后面的层覆盖前面的同 ID 配方。对照 [failing.json](../examples/failing.json) 和 [覆盖文件](../examples/overlay/data/demo/recipe/planks.json) 可以复现一个循环。

| 文件或键 | 含义 |
| --- | --- |
| `platform`、`minecraft`、`neoforge` | `neoforge-1.21.1`、`1.21.1`、`21.1.x`，最后一段填实际数字 |
| `input`、`adapter` | 此路径用 `datapacks` 和 `generic`，只支持静态分析 |
| `mods` | 显式声明已安装的模组 ID。这里不能从配方命名空间推断某个模组一定存在 |
| `graph` | `targets` 列出目标，`sources.items` 填已确认的开局物品，`checkMachines` 打开设备检查。每个开局来源都会影响可达性 |
| `machines` | `machinesByType` 记录设备要求，外层数组中的条件全部需要满足，内层数组提供替代选项 |
| `audit`、`questRules`、`whitelist` | 审核阈值、任务策略、例外。先保留示例的空策略，查清证据再填 |
| `aliases`、`display` | 可选的资源名和工艺描述覆盖，见下文 |
| `packages` | 可选的声明式规则锁文件，操作见[社区包](../community/) |

```sh
python modpackscope.py analyze --profile examples/minimal/profile.json --out out/clean
python modpackscope.py query trace demo:workbench --out out/clean/index.html
```

在「解析覆盖」确认缺失的层。纯数据包模式没有执行 KubeJS、世界生成或服务端检查。对照完整整合包时，不能把这份局部报告中没找到的来源当成游戏中不存在。

## 再接完整项目

`input` 切换为 `project` 后，需要接入方提供实际发布包、脚本和自己的快照。当前真实验证样本是 [UBNH 接入目录](https://github.com/Yukk1o/Unbound-New-Horizons/tree/codex/recipe-graph/tools/recipe-graph)。其中的物品规则、游戏资源、导出器和快照由接入方维护。迁移时按下面顺序检查。

1. 设 `projectRoot` 和 `snapshots`，分别指向含 `kubejs/` 的项目根与数据目录。填入 `release.url`、`release.sha256` 和 `serverConfigs`。发布包需有 `modrinth.index.json` 和 `overrides/mods/*.jar`，工具不负责从任意启动器清单安装所有模组。
2. 用本包对应版本的客户端、模组与配置准备底层配方和原版数据。通过 `python ci.py run collect --help` 查看 `--write-l0`、`--write-vanilla` 的输入。语言用 `resource_names`，地形与生物用 `mining`、`spawns`，多方块模板用 `structures`。这些命令均可跟 `--help`，运行前设 `RECIPE_CI_PROFILE` 指向本包。旧快照只能在确认兼容后复用。
3. 复核 `graph` 中启用的来源、维度入口、机器和结构。开启 `multiblocks` 会向已加载扩展请求建造条件。FTB Quests 的章节、语言、前置和任务策略应来自同一版本。以任务提示为待核对线索，能提前合成不必然代表违反玩法。
4. 需要额外行为时，给 `adapter` 填自己的 ID，通过 `RECIPE_CI_ADAPTER` 显式绑定受信任的包目录。目录的 `__init__.py` 导出同名 `PACK_ID` 和 `RULES = Adapter(...)`。把项目自己的 ID 与 `extension_options` 放在这里。独立发布的代码插件走[入口点和锁文件](development.md#代码插件)。
5. 用实际模组运行临时服务端时，另需能在该实例写出格式 2 配方导出的脚本。`exportFile` 是单个 JSON 文件名，导出位置为服务端的 `kubejs/exported/`。`interactionProbe` 对应适配器注册的探针。`serverFolders`、`serverConfigs`、`patches` 与 `clientOnly` 只填本包需要的目录、文件和过滤项。按[运行参考](reference.md)保留安装日志、两套报告和对应的基线。

## 资源名和工艺文案

`aliases.json` 的键可以是物品 ID、工艺 ID 或伪节点。单字符串表示中文。需要双语时为同一键声明两种语言。

```json
{
  "demo:press": {"zh_cn":"冲压机","en_us":"Press"},
  "recipe_graph:mine": {"zh_cn":"天然采掘","en_us":"Natural mining"}
}
```

离线图谱可独立切换界面语言和物品名。物品优先使用用户载入的游戏资源，然后是配置别名、语言表和扩展提供的显示名。找不到译名时保留可搜索的 ID。任务原文和原始探针证据按来源保留。`display.json` 按语言和工艺 ID 覆盖某个字段，支持 `input`、`tool`、`toolAmount`、`note`，空的 `note` 隐藏默认说明。

```json
{
  "zh_cn": {"demo:stamp": {"tool":"模具","toolAmount":"不消耗"}},
  "en_us": {"demo:stamp": {"tool":"Die","toolAmount":"Retained"}}
}
```

## 模组版本与证据

| 证据 | 可作出的判断 |
| --- | --- |
| 摘要匹配 | 扩展或适配器明确支持这个 JAR 的 SHA-256，仍要核对当前配置与探针覆盖 |
| 旧快照或文件名兼容 | 只沿用对应扩展允许的兼容路径，升级后重新采集并做实测回归 |
| 版本未知或摘要不符 | 不把旧版特殊行为当作当前版本的实测结论，检查跳过原因和未覆盖字段 |

安装列表、插件锁、模组摘要和发布包 SHA-256 各有用途。锁定 Python 插件版本不会验证模组字节。游戏版本匹配也不能证明其他机器配方、战利品和维度入口都已扫描。
