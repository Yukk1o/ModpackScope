# 用 Docker 自托管

下面的 Linux 示例在一次性容器中检查内置数据包。先在解压后的引擎根目录准备 Python 镜像和可写的结果目录。该示例无需模组、Java、游戏账户或 EULA 设置。

```sh
docker pull python:3.12-slim
mkdir -p out/docker
docker run --rm --pull=never --network=none --read-only \
  --cap-drop=ALL --security-opt=no-new-privileges \
  --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,nosuid,size=128m \
  -e PYTHONDONTWRITEBYTECODE=1 \
  -v "$PWD:/engine:ro" -v "$PWD/out/docker:/result" -w /engine \
  python:3.12-slim python modpackscope.py check \
  --profile examples/minimal/profile.json --out /result
```

检查 `out/docker/gate.json` 的 `blocked` 和 `exitCode`，在浏览器里打开 `out/docker/index.html`。如需测试拦截，将 `--profile` 换成 `examples/failing.json`，给这一轮挂载新的输出目录。预期退出码为 `5`。

## 接入真实项目

1. 将整合包仓库只读挂载到单独目录。通过 `--profile` 指向项目配置，需要自定义 Python 适配器时设置 `RECIPE_CI_ADAPTER` 容器内路径。配置相对路径以配置所在目录为准。KubeJS 另需 Node.js 22。
2. 服务端流程还需 JDK 21、`curl`、可写的临时工作目录和已验证的发布包。先联网准备并核验镜像、安装器、模组与依赖，再把缓存只读挂入离线作业。缓存不完整时应终止，不能把缺失证据视作通过。只对已审阅的项目启动服务端，且仅在操作者明确接受 Minecraft EULA 后启用。
3. 每次运行使用独立输出目录，记录引擎版本、整合包提交、发布包摘要和基线标识。保留失败报告。更新基线前核对图类型、模组指纹和检查策略。

多用户环境请限制 CPU、内存和进程数。容器无需宿主 Docker 套接字、SSH 私钥或仓库写入权限。通用引擎只提供分析命令，仓库同步、缓存管理和触发频率由调用方控制。

[配置和数据准备](../docs/adapters.md) · [服务端阶段和退出码](../docs/reference.md)
