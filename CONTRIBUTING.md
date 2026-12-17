# 参与 ModpackScope

如果一个物品被误判为可达或卡关，最有用的线索是**第一件物品该怎样获得**。请提供能重现问题的最少几条配方、来源和前置。附上平台、模组版本、工具版本以及预期结果。真实服务端样本请注明测试条件和未覆盖的情况。

- [提交兼容性问题](https://github.com/Yukk1o/ModpackScope/issues/new?template=compatibility.yml)前，先移除本地用户名、地址、凭据和不可再分发的内容。无需上传整包、存档或原始日志。
- 分享规则或字段映射，按[社区投稿说明](community/)新增一个版本的 `pack.json`。代码插件另行发布，通过入口点和锁文件接入。
- 修改分析逻辑，先读[开发者指南](docs/development.md)。新模组行为放入所属扩展，某个整合包独有的规则和快照留在调用方。测试用最小合成数据，分别验证启用和禁用时的结果。
- 修改报告时核对中英文切换、未知值和 ID 模式，并说明已有报告的兼容范围。门禁发生变化时，在 PR 中给出变更前后的证据。

在 Python 3.11 或 3.12 和 Node.js 22 环境中运行以下命令。可选 MCP 测试使用 `requirements-mcp.txt`。

```sh
python -m unittest discover -s .
python modpackscope.py packs catalog community
python modpackscope.py check --profile examples/minimal/profile.json --out out/base
```

请只提交有权公开分发的内容。引擎代码采用 [MIT](LICENSE) 许可，社区数据包在清单中标明各自的许可。
