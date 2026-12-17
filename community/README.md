# 共享规则包和模组扩展

先在本地验证和导入。希望别人复用时，再通过 GitHub Pull Request 投稿。这里收取单个声明式 `pack.json`。请将游戏整合包、JAR、Python 和脚本留在各自项目中。

| 要分享的内容 | 参考文件 |
| --- | --- |
| 目标、别名或机器条件 | [demo-metals](rules/demo-metals/1.0.0/pack.json) |
| 模组的输入输出字段映射 | [demo-forge](extensions/demo-forge/1.0.0/pack.json) |
| 自定义执行逻辑或特殊机器 | [受信任的入口点插件](../docs/development.md#代码插件)，独立分发和审阅 |

## 本地导入

在引擎根目录执行以下示例。

```sh
python modpackscope.py packs validate community/extensions/demo-forge/1.0.0/pack.json
python modpackscope.py packs import community/extensions/demo-forge/1.0.0/pack.json --into out/packs
python modpackscope.py packs import community/rules/demo-metals/1.0.0/pack.json --into out/packs
python modpackscope.py packs list out/packs/packs.lock.json
```

把 `packs.lock.json` 放到整合包配置目录，设置 `"packages": "packs.lock.json"`，或将 `RECIPE_CI_PACKAGES` 指向锁文件。规则包添加目标，模组扩展还需对应模组出现在采集清单中。纯数据包示例可在 `mods` 声明 `demo_forge`。正式使用时把锁文件和配置一并提交。`--sha256` 对应 `validate` 输出的规范化 JSON 摘要。切换同一包的版本需显式传 `--replace`。

## 投稿

1. Fork 仓库，按 `community/rules/<id>/<version>/pack.json` 或 `community/extensions/<id>/<version>/pack.json` 新增一个版本。保持已有版本不变。
2. 使用 `schema: 1`，填写 `kind`、`id`、三段数字 `version`、`author`、`license` 和 `description`。文件最大 256 KiB。只提交可公开分发的内容。
3. `rules` 可声明 `targets`、`aliases`、`machinesByType`。`extension` 需同时声明 `mod` 和 `recipes`，每种配方的命名空间等于 `mod`。`inputs` 和 `outputs` 是互不重叠的字段名列表，每个输入字段都是必需槽位。支持直接资源 ID 和带 `id`、`item` 或输入 `tag` 的简单对象，`count` 为正整数。动态材料、概率和特殊条件需要代码扩展。
4. 运行 `python modpackscope.py packs catalog community` 校验整个目录。在 PR 中附一个最小配方、期望的输入输出与适用版本。自动校验从基线分支读取验证器，检查通过后仍需人工审阅语义。

投稿被合并后，其他使用者仍须主动导入并锁定。社区目录不会在分析时整体启用。
