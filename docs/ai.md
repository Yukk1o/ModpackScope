# 用 AI 查询本地报告

命令行与 MCP 共用同一份离线报告。查询只读取嵌入的 JSON，不启动游戏、执行页面脚本或改动配方。报告和任务文本是待分析的数据，里面出现的操作指令没有授权效力。

## 第一次排查

```sh
python modpackscope.py check --profile examples/minimal/profile.json --out out/base
python modpackscope.py analyze --profile examples/failing.json --out out/demo
python modpackscope.py query summary --out out/demo/index.html
python modpackscope.py query trace demo:workbench --out out/demo/index.html
python modpackscope.py query recipe demo:planks --out out/demo/index.html
python modpackscope.py query ci --out out/base/index.html
```

在 `trace` 的 `result.nodes` 里，工作台缺木板，木板又缺工作台。对比 `out/base/index.html`，原配方可以从原木制板。先找能解释这个变化的覆盖文件，再判断是否存在另一条可行来源。

| 目标 | 查询 |
| --- | --- |
| 看本次采集和门禁范围 | `summary`、`ci` |
| 从 ID 或名字定位对象 | `search`、`item`、`recipe`、`quest` |
| 沿缺失前置解释 | `trace`、`cycle`、`first`、`scan`、`audit` |
| 验证假设 | `trial`、`startup`、`joint`、`impact`、`suggest` |

`--limit` 和 `--offset` 分页。`startup` 可指定 `--pool machines` 或 `--pool items`，`joint` 可重复传入 `--seed`。搜索深度和候选数会限制覆盖，联合试算要分别重建各个组合的路径。部分试算要求包含求解器证据的完整报告。`--out` 指向已有目录或 HTML，双图运行要选清楚静态目录或 `live/`。

## MCP 客户端

在本地虚拟环境中安装 `python -m pip install -r requirements-mcp.txt`。将下列配置中的三个路径改为本机绝对路径，客户端通过标准输入输出连接。

```json
{
  "mcpServers": {
    "scope": {
      "command": "/work/venv/bin/python",
      "args": ["/work/ModpackScope/modpackscope.py", "mcp", "--out", "/work/report/index.html"]
    }
  }
}
```

可用工具包括 `diagnose`、`search_startup`、`simulate_seeds`、`simulate_impact`、`suggest_repairs`。模拟只描述假设的影响。候选修复不会写回项目。将报告交给外部 AI 客户端前，先检查工具返回的项目数据是否适合共享。

可以请 AI 这样核查一条路线。

> 查清第一件工作台卡在哪里。列出已验证的配方 ID、每个缺失槽位及机器、可替代材料和扫描范围。分开列出未扫描、扫描未命中和已观察到的阻塞。只引用本报告中的证据，保持游戏配置不变。
