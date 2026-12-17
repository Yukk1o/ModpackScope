"""Turn provider-supplied structures into construction and workstation dependencies."""
from collections import Counter
from dataclasses import dataclass

from recipe_graph.artifacts.nbt import template
from recipe_graph.paths import DATA_DIR, REPO_ROOT

CACHE = DATA_DIR / "structures.json"
KUBE = REPO_ROOT / "kubejs"
BUILD = "recipe_graph:build"


@dataclass(frozen=True)
class StructureUse:
    """Any listed building satisfies this use. Each additional slot is mandatory."""
    key: str
    alternatives: tuple[str, ...] = ()
    extra_slots: tuple[dict, ...] = ()


def catalog(enabled, products=frozenset()):
    result = {}
    for provider in enabled.values():
        if not (load := getattr(provider, "structures", None)):
            continue
        local = {}
        load(local, CACHE, KUBE, template)
        for key, info in local.items():
            if key in result:
                raise ValueError(f"多方块结构重复注册 {key}")
            layers = info["layers"]
            if not layers or not layers[0] or not layers[0][0]:
                raise ValueError(f"多方块结构为空 {key}")
            width, depth = len(layers[0][0]), len(layers[0])
            if any(len(layer) != depth or any(len(row) != width for row in layer) for layer in layers):
                raise ValueError(f"多方块结构尺寸不一致 {key}")
            info["size"] = [width, len(layers), depth]
            info["parts"] = dict(Counter(x for layer in layers for row in layer for x in row if x))
            info.setdefault("tools", [])
            info.setdefault("disabled", False)
            info["uses"] = []
            if resolve := getattr(provider, "structure_parts", None):
                resolve(info, products)
            result[key] = info
    return result


def attach(recipes, records, enabled):
    products = frozenset(x for row in recipes for x in row["outputs"])
    structures = catalog(enabled, products)
    raw = {row["id"]: row for row in records}
    unsupported = Counter()
    for row in recipes:
        owner = enabled.get(row["type"].partition(":")[0])
        match = getattr(owner, "structure_use", None)
        if not match:
            continue
        rid = row["id"]
        use = match(row, raw.get(row.get("source", rid)) or raw.get(rid), structures, products)
        if not use:
            continue
        keys = [key for key in (use.key, *use.alternatives) if key in structures]
        choices = ["@built/" + key for key in keys]
        # A declared building without a template is an unresolved machine, never a free recipe.
        row["inputs"].append({"raw": choices or ["@built/" + use.key], "alts": choices, "machine": True})
        if not keys:
            unsupported[use.key] += 1
            continue
        row["structure"] = keys[0]
        for key in keys:
            structures[key]["uses"].append(rid)
        for slot in use.extra_slots:
            row["inputs"].append({**slot, "machine": True})
            for key in keys:
                structures[key].setdefault("extraUses", {}).setdefault(slot["raw"][0], []).append(rid)
    for key, info in structures.items():
        alternatives = info.pop("alternatives", {})
        slots = [{"raw": [item], "alts": alternatives.get(item, [item]), "count": count}
                 for item, count in info["parts"].items()]
        slots.extend({"raw": [x], "alts": [x], "count": 1, "tool": True} for x in info["tools"])
        rid = "@build/" + key
        recipes.append({"id": rid, "source": rid, "type": BUILD, "inputs": slots,
                        "outputs": ["@built/" + key], "ok": not info["disabled"]})
    return {"structures": structures, "unmappedStructures": dict(unsupported)}
