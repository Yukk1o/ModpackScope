"""Refresh static structure templates through providers declared by the supplied JARs."""
import argparse
import json

from recipe_graph.artifacts.archives import mod_archives
from recipe_graph.artifacts.nbt import template
from recipe_graph.collection.collect import declared_mods
from recipe_graph.extensions import hooks
from recipe_graph.paths import DATA_DIR


def extract(mods):
    result = {}
    for jar in mod_archives(mods):
        for meta in ("META-INF/neoforge.mods.toml", "META-INF/mods.toml"):
            if meta not in jar.namelist():
                continue
            ids = dict.fromkeys(declared_mods(jar.read(meta).decode("utf-8", "replace")))
            for read in hooks(ids, "structure_templates"):
                for key, layers in read(jar, template):
                    if key in result:
                        raise ValueError(f"结构快照键重复 {key}")
                    result[key] = layers
            break
    if not result:
        raise ValueError("已安装的扩展未提供可读取的结构模板")
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mods", required=True)
    args = parser.parse_args()
    templates = extract(args.mods)
    DATA_DIR.mkdir(exist_ok=True, parents=True)
    (DATA_DIR / "structures.json").write_text(json.dumps(templates, sort_keys=True, separators=(",", ":")), "utf8")


if __name__ == "__main__":
    main()
