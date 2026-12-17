"""Read Minecraft structure NBT for templates, terrain and container evidence."""
import gzip
import io
import struct


def read_nbt(raw):
    stream = io.BytesIO(gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw)

    def num(fmt):
        return struct.unpack(">" + fmt, stream.read(struct.calcsize(">" + fmt)))[0]

    def string():
        return stream.read(num("H")).decode("utf8", "replace")

    def read(kind):
        if 1 <= kind <= 6:
            return num("bhiqfd"[kind - 1])
        if kind == 8:
            return string()
        if kind == 10:
            obj = {}
            while child := num("B"):
                key = string()
                obj[key] = read(child)
            return obj
        if kind in (7, 9, 11, 12):
            child = num("B") if kind == 9 else {7: 1, 11: 3, 12: 4}[kind]
            return [read(child) for _ in range(num("i"))]
        raise ValueError(f"未知 NBT 类型 {kind}")

    if num("B") != 10:
        raise ValueError("结构根节点应为 Compound")
    string()
    return read(10)


def template(raw):
    root = read_nbt(raw)
    w, h, d = root["size"]
    layers = [[[None] * w for _ in range(d)] for _ in range(h)]
    for block in root["blocks"]:
        x, y, z = block["pos"]
        state = root["palette"][block["state"]]
        name = state["Name"]
        if name not in ("minecraft:air", "minecraft:structure_void"):
            layers[y][z][x] = name
    return layers
