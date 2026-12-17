# 开发者指南

目标是让同一份采集证据服务于离线图谱、AI 查询和自动检查。改动前先找出拥有这条规则的模块，再为它写一个最小反例。

## 本地环境

开发和测试使用 Python 3.11 或 3.12、Node.js 22。可选的 MCP 测试另装 `requirements-mcp.txt`。引擎测试不需要游戏或真实整合包。

```sh
python -m unittest discover -s .
python modpackscope.py check --profile examples/minimal/profile.json --out out/base
python modpackscope.py check --profile examples/failing.json --out out/failing --mode incremental --baseline out/base
```

最后一条命令预期返回 `5`。在 `out/failing/gate.json` 检查 `blocking.dependency` 及 `blocking.target`，然后打开同目录的 `index.html`。通过的样本和失败的样本都要保留。

## 领域边界

| 位置 | 职责 | 约束 |
| --- | --- | --- |
| `modpackscope.py`、`ci.py`、`scripts/action.py` | 用户命令、子进程与作业编排 | 工作目录和输入由调用者指定 |
| `recipe_graph/collection`、`js/` | 分层采集、资源表与 KubeJS 兼容执行 | 记录覆盖和未解析输入，不能把未执行事件算作物品来源 |
| `recipe_graph/graph` | 归一化、依赖索引、前向可达性、必要依赖组、建造槽位 | 图算法不能反向调用 HTML 或服务端。`routes.py` 与 `cycles.py` 保持独立 |
| `recipe_graph/sources` | 采掘、掉落、维度、容器与交互证据 | 区分观察到的条件、假设和未覆盖内容 |
| `recipe_graph/extensions` | 由模组 ID 选中的格式、机器、探针、名称和玩法 | 新模组语义放在所属扩展，项目特例留在调用方适配器 |
| `recipe_graph/checks`、`runtime` | 任务、配方冲突、收支、门禁与双图对账 | 同时保留原始差异和经验证的解释 |
| `recipe_graph/artifacts`、`reporting`、`web/` | 报告数据、AI 工具、双语离线界面 | 展示层只消费证据，不能修改门禁或游戏文件 |

`analysis.py` 负责组装一次分析。不要把不带阶段的闭包和分阶段、含延迟掉落的路径传播混成一个判定。提交前跑 `tests/core/test_layers.py` 覆盖的边界检查。

## 添加一种规则

- 新目标、别名、机器条件或固定 JSON 字段映射，先试[声明式包](../community/)。
- 需要 Python 解析器、特殊产量、交互或派生名称，使用受信任的代码扩展。
- 仅某个项目成立的映射、脚本约定、固定摘要和实测条件，由该项目的 `Adapter` 提供。不会随独立引擎发行。

### 代码插件

[示例工程](../examples/press-plugin/)包含可安装的入口点。先在隔离的 Python 环境里审阅并安装，再显式锁定。

```sh
python -m pip install --no-deps ./examples/press-plugin
python modpackscope.py plugins list
python modpackscope.py plugins lock --extension demo_press --out out/plugins.lock.json
python modpackscope.py plugins check out/plugins.lock.json
```

将 `RECIPE_CI_PLUGINS` 指向锁文件的绝对路径，再运行带有相应模组的配置。也可在引擎本地的 `project.json` 中用 `plugins` 指向锁文件。`recipe_graph.extensions` 的入口点名称须与 `MOD_ID` 相同，`recipe_graph.adapters` 须与 `PACK_ID` 相同。模块声明 `PLUGIN_API = 1`，适配器还需导出 `RULES`。锁记录分发包、版本与入口模块，不能代替安装包哈希校验。仅安装或在配方中写出命名空间不会启用外部代码。

### 扩展钩子

`extensions.select` 从模组清单选取提供者。采集、分析和展示应使用同一版本和锁。每次命令只处理一份配置，避免跨项目复用已导入的模块。

| 钩子 | 输入与产出 |
| --- | --- |
| `balance(typ, raw, add)` | 只处理自己识别的格式。无关类型返回 `False`，支持的格式记录收支后返回 `True`。已识别但数量不确定时显式报告不支持 |
| `structures(result, cache, kube, template)` | 填入结构 ID 和矩形 `layers[y][z][x]`。空格使用 `None`。可附来源、工具和数量上限 |
| `structure_parts(info, products)` | 生成可替代部件的 `alternatives`。空候选保留为阻塞线索 |
| `structure_use(row, record, structures, products)` | 返回 `StructureUse` 或 `None`。可替代建筑满足其一即可，额外槽位逐一检查 |
| `SANDBOX_EVENTS` | 只声明可忽略的事件组。真正的行为必须有单独的采集或实测证据 |
| `NAME_PREFIXES`、`translate_name(table, key, lang)` | 收录扩展自己的语言键，完整译名缺失时生成同命名空间的变体名 |
| `describe(out)` | 用 `out.name`、`out.term`、`out.process`、`out.building`、`out.slot_hint`、`out.machine_test`、`out.runtime_note` 输出两种语言的纯数据。动态资源引用用 `out.ref` |

参照 [MMCR](../recipe_graph/extensions/mmcr/)、[沉浸工程](../recipe_graph/extensions/immersiveengineering/) 和 [林业词表](../recipe_graph/extensions/forestry/names.json)。验证禁用、单独启用和多扩展共存。控制器本身不能代替完整建造条件，探针单次选中也不能推断所有输入的结果。

## 修改界面或报告协议

`web/i18n/` 两份 JSON 的键和占位符必须一一对应。通用分类、栏目和状态码由 [vocabulary.json](../recipe_graph/reporting/vocabulary.json) 声明，导出时写入报告。扩展通过 `out.term("processKeys", "pressure", "压力", "Pressure")` 等方法补充词表。凡涉及行为的新增页面还要绑定本地渲染函数，报告数据不能提供可执行片段。

测试至少覆盖缺少译名、未知枚举、原始 ID 模式、扩展开关和本地别名覆盖。用离线 HTML 检查界面切换、筛选、原地展开和本地资源。用户提供的任务文本、原始 JSON 和日志保持原样。查看 `tests/core/test_i18n.py`、`test_resource_names.py`、`test_structures.py` 和 `test_display.py`。
