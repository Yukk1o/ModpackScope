"""GitHub Actions integration. The caller checks out its own pack first."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


ENGINE = Path(__file__).resolve().parents[1]


def argument(name, default=""):
    text = os.environ.get("SCOPE_" + name, default)
    if "\r" in text or "\n" in text:
        raise ValueError(f"Invalid line break in {name}")
    return text


def inside(workspace, value):
    path = (workspace / value).resolve()
    if path == workspace or not path.is_relative_to(workspace):
        raise ValueError("Choose a path inside the checkout")
    return path


def output(name, value):
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf8") as stream:
            stream.write(f"{name}={value}\n")


def run():
    root = Path(os.environ["GITHUB_WORKSPACE"]).resolve(strict=True)
    stage = argument("STAGE", "static")
    mode = argument("MODE", "strict")
    if stage not in {"static", "runtime"} or mode not in {"incremental", "strict"}:
        raise ValueError("Invalid stage or gate-mode")
    if stage == "runtime":
        if os.environ.get("GITHUB_EVENT_NAME", "").startswith("pull_request"):
            raise ValueError("Runtime is disabled for pull requests")
        if argument("EULA") != "true":
            raise ValueError("Runtime requires explicit eula-accepted: true")
        if not sys.platform.startswith("linux"):
            raise ValueError("Runtime requires Linux")
    if mode == "incremental" and not argument("BASELINE"):
        raise ValueError("Incremental mode requires baseline")
    profile = inside(root, argument("PROFILE"))
    if not profile.is_file():
        raise ValueError("Profile must point to the pack's JSON file")
    folder = inside(root, argument("OUT", "modpackscope-out"))
    if set(str(folder)).intersection("*?[]{}!\r\n") or (folder.exists() and any(folder.iterdir())):
        raise ValueError("Use a new or empty output folder without glob syntax")
    env = dict(os.environ, RECIPE_CI_PROFILE=str(profile), RECIPE_CI_OUT=str(folder), PYTHONUTF8="1")
    env.pop("MINECRAFT_EULA", None)
    env.pop("RECIPE_CI_ADAPTER", None)
    if argument("ADAPTER"):
        env["RECIPE_CI_ADAPTER"] = str(inside(root, argument("ADAPTER")))
    flags = ["--mode", mode]
    for var, flag in [("BASELINE", "--baseline"), ("BASELINE_RUN", "--baseline-run"),
                      ("PREVIOUS", "--previous"), ("PREVIOUS_RUN", "--run")]:
        if value := argument(var):
            flags.extend([flag, value])
    folder.mkdir(parents=True, exist_ok=True)
    output("folder", folder)
    main = folder / "live" if stage == "runtime" else folder
    output("report", main / "index.html")
    output("gate", main / "gate.json")
    cli = [sys.executable, str(ENGINE / "ci.py")]

    def check(*args, **kwargs):
        return subprocess.run([*cli, *args], cwd=root, env=env, check=True, **kwargs)

    def stage_command(*args):
        return subprocess.run([*cli, *args], cwd=root, env=env).returncode

    if stage == "static":
        return stage_command("static", *flags)

    def config(field):
        return check("run", "ci_profile", field, stdout=subprocess.PIPE, text=True).stdout.strip()

    def download(url, dest):
        subprocess.run(["curl", "--proto", "=https", "-fsSL", "--retry", "3", "-o", dest, url], check=True)

    summary = env.get("GITHUB_STEP_SUMMARY") or folder / "summary.md"
    with TemporaryDirectory(dir=env.get("RUNNER_TEMP"), prefix="modpackscope-") as temp:
        server = Path(temp) / "server"
        server.mkdir()
        pack = Path(temp) / "release.zip"
        download(config("release"), pack)
        check("run", "ci_server", server, "--prepare", pack)
        download(config("installer"), server / "installer.jar")
        with (server / "installer.log").open("wb") as log:
            status = subprocess.run(["java", "-jar", "installer.jar", "--installServer"], cwd=server,
                                    stdout=log, stderr=subprocess.STDOUT).returncode
        shutil.copyfile(server / "installer.log", folder / "installer.log")
        if status:
            raise ValueError("NeoForge installation failed, see installer.log")
        check("run", "installer_check", server)
        shutil.copyfile(server / "installer_check.json", folder / "installer_check.json")
        check("run", "server_compat", server)
        check("collect", "--server", server)
        try:
            subprocess.run([*cli, "run", "ci_server", server, "--conflicts", folder], cwd=root,
                           env={**env, "MINECRAFT_EULA": "true"}, check=True)
        finally:
            if (server / "logs/latest.log").exists():
                check("run", "server_log", server, folder)
        snapshot = server / "kubejs/exported" / config("export")
        check("run", "runtime_diff", snapshot, "--summary", summary)
        check("run", "runtime_graph", snapshot)
        check("run", "runtime_trend", folder / "runtime_diff.json", "--summary", summary)
        results = [stage_command("render", "--out", path) for path in (folder, main)]
        for path, code in zip((folder, main), results):
            if code not in (0, 2) or not (path / "index.html").is_file():
                raise ValueError(f"Rendering failed for {path} with exit {code}")
        check("run", "graph_diff", folder, "--summary", summary)
        return stage_command("run", "cycle_gate", folder, main, "--summary", summary, *flags) or max(results)


if __name__ == "__main__":
    try:
        result = run()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"ModpackScope: {exc}", file=sys.stderr)
        result = 1
    output("exit-code", result)
    raise SystemExit(result)
