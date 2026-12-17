"""Build a portable name catalog. KubeJS overrides are re-read at HTML export."""
from recipe_graph.paths import DATA_DIR, REPO_ROOT, SETTINGS
import argparse
import gzip
import json
import re
import zipfile
from pathlib import Path

from recipe_graph.artifacts.archives import mod_archives
from recipe_graph.extensions import hooks

SNAPSHOT = DATA_DIR / "names.json.gz"
LANG = ("zh_cn", "en_us")
FILE = re.compile(r"(?:^|/)assets/[^/]+/lang/(zh_cn|en_us)\.json$")
PREFIX = ("item", "block", "fluid", "fluid_type", "chemical", "gas", "entity",
          "material", "modifier", "tag.item", "tag.fluid", "tag.block", "tag.entity_type")


def extra_prefixes(providers):
    return tuple(prefix for provider in providers.values() for prefix in getattr(provider, "NAME_PREFIXES", ()))


def merge(table, raw, extra=()):
    prefixes = tuple(p + "." for p in (*PREFIX, *extra))
    for key, value in json.loads(raw.decode("utf-8-sig")).items():
        if not isinstance(value, str) or not value.strip() or len(value) > 96:
            continue
        if not key.startswith(prefixes):
            continue
        if key.endswith((".desc", ".description", ".tooltip", ".flavor")):
            continue
        table[key] = re.sub("§.", "", value).strip()


def language_files(jar, root=""):
    for name in sorted(jar.namelist()):
        match = FILE.search(name)
        if match and name.startswith(root + "assets/"):
            yield match[1], jar.read(name)


def read_jar(names, jar, root="", extra=()):
    for lang, content in language_files(jar, root):
        merge(names[lang], content, extra)


def snapshot(pack, client, index):
    names = {lang: {} for lang in LANG}
    with zipfile.ZipFile(client) as jar:
        read_jar(names, jar)
    assets = json.loads(index.read_text(encoding="utf8"))["objects"]
    digest = assets["minecraft/lang/zh_cn.json"]["hash"]
    merge(names["zh_cn"], (index.parents[1] / "objects" / digest[:2] / digest).read_bytes())
    from recipe_graph.collection.collect import declared_mods
    installed, translations = {}, []
    for jar in mod_archives(pack):
        translations.extend(language_files(jar))
        for meta in ("META-INF/neoforge.mods.toml", "META-INF/mods.toml"):
            if meta in jar.namelist():
                installed.update(dict.fromkeys(declared_mods(jar.read(meta).decode("utf8", "replace"))))
                break
    extra = tuple(prefix for fields in hooks(installed, "NAME_PREFIXES") for prefix in fields)
    for lang, content in translations:
        merge(names[lang], content, extra)
    if pack.is_file():
        with zipfile.ZipFile(pack) as jar:
            read_jar(names, jar, "overrides/kubejs/", extra)
    return names


def catalog(path=SNAPSHOT, assets=REPO_ROOT / "kubejs/assets", *, providers=None):
    extra = extra_prefixes(providers or {})
    if SETTINGS.get("input") == "datapacks" and not path.exists():
        names = {lang: {} for lang in LANG}
    else:
        with gzip.open(path, "rt", encoding="utf8") as f:
            names = json.load(f)
    for lang in LANG:
        for file in sorted(assets.glob("*/lang/" + lang + ".json")):
            merge(names[lang], file.read_bytes(), extra)
    return names


def translate(table, rid, entity=False, *, lang=None, providers=None):
    if ":" not in rid:
        return None
    ns, key = rid.split(":", 1)
    if rid.startswith("#"):
        kind, _, body = rid[1:].partition(":")
        if ":" not in body:
            kind, body = "item", rid[1:]
        return table.get("tag." + kind + "." + body.replace(":", ".").replace("/", "."))
    if entity:
        return table.get("entity." + ns + "." + key)
    for prefix in PREFIX:
        if prefix.startswith("tag."):
            continue
        value = table.get(prefix + "." + ns + "." + key.replace("/", "."))
        if value and not re.search(r"%(\d+\$)?s", value):
            return value
    provider = (providers or {}).get(ns)
    if resolve := getattr(provider, "translate_name", None):
        if value := resolve(table, key, lang):
            return value
    if key.startswith("flowing_"):
        return translate(table, ns + ":" + key[8:], lang=lang, providers=providers)
    return None


def lookup(names, resources, entities=(), *, providers=None):
    result = {}
    file = DATA_DIR / "zh_cn_fallback.json"
    fallback = json.loads(file.read_text(encoding="utf8")) if file.is_file() else {}
    for lang, table in names.items():
        rows = {x: name for x in sorted(resources) if (name := translate(table, x, lang=lang, providers=providers))}
        if lang == "zh_cn":
            for x in resources:
                if x in fallback:
                    rows.setdefault(x, fallback[x])
        for x in resources:
            if x.startswith(("fluid:", "chem:")):
                kind, rid = x.split(":", 1)
                suffix = {"fluid": "流体", "chem": "化学品"}[kind] if lang == "zh_cn" else kind
                name = table.get(("chemical" if kind == "chem" else kind) + "." + rid.replace(":", "."))
                name = name or translate(table, rid, lang=lang, providers=providers) or (fallback.get(rid) if lang == "zh_cn" else None)
                rows[x] = (name or rid) + " · " + suffix
        for x in sorted(entities):
            if name := translate(table, x, True):
                rows["@" + x] = name
        result[lang] = rows
    return result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--mods", type=Path, required=True)
    p.add_argument("--client", type=Path, required=True)
    p.add_argument("--index", type=Path, required=True)
    args = p.parse_args()
    names = snapshot(args.mods, args.client, args.index)
    raw = json.dumps(names, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    SNAPSHOT.write_bytes(gzip.compress(raw, mtime=0))
    print({lang: len(rows) for lang, rows in names.items()})


if __name__ == "__main__":
    main()
