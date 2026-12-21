"""Minimal binary glTF writer: quantized attributes, shape targets, meshopt compression."""

import json
import struct

import meshoptimizer as mo
import numpy as np

EXTENT = 2.0  # metres covered by a signed 16-bit coordinate
TYPES = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}
COMPONENT = {np.dtype("int8"): 5120, np.dtype("uint8"): 5121, np.dtype("int16"): 5122, np.dtype("uint16"): 5123}


class Writer:
    def __init__(self, notice="CC0 1.0"):
        self.notice = notice
        self.data, self.plain = bytearray(), 0
        self.views, self.accessors, self.meshes, self.nodes = [], [], [], []

    def _view(self, encoded, count, stride, mode):
        while len(self.data) % 4:
            self.data.append(0)
        size = count * stride
        view = {"buffer": 1, "byteOffset": self.plain, "byteLength": size}
        if mode == "ATTRIBUTES":
            view["byteStride"] = stride
        packed = {"buffer": 0, "byteOffset": len(self.data), "byteLength": len(encoded), "byteStride": stride, "mode": mode, "count": count}
        view["extensions"] = {"EXT_meshopt_compression": packed}
        self.views.append(view)
        self.data += encoded
        self.plain += (size + 3) // 4 * 4
        return len(self.views) - 1

    def attribute(self, values, normalized=False, bounds=False):
        count, width = values.shape
        stride = (values.itemsize * width + 3) // 4 * 4
        raw = np.zeros((count, stride), np.uint8)
        raw[:, : values.itemsize * width] = np.ascontiguousarray(values).view(np.uint8).reshape(count, -1)
        entry = {
            "bufferView": self._view(mo.encode_vertex_buffer(raw, count, stride), count, stride, "ATTRIBUTES"),
            "componentType": COMPONENT[values.dtype], "count": count, "type": TYPES[width],
        }  # fmt: skip
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry |= {"min": values.min(0).tolist(), "max": values.max(0).tolist()}
        self.accessors.append(entry)
        return len(self.accessors) - 1

    def index(self, faces, vertices):
        flat = np.ascontiguousarray(faces, np.uint32).ravel()
        encoded = mo.encode_index_buffer(flat, len(flat), vertices)
        self.accessors.append({
            "bufferView": self._view(encoded, len(flat), 2, "TRIANGLES"),
            "componentType": 5123, "count": len(flat), "type": "SCALAR",
        })  # fmt: skip
        return len(self.accessors) - 1

    def mesh(self, name, faces, v, n, uv, joints, weights, zone, morphs, morph_names):
        metres = lambda x: np.round(x / EXTENT * 32767).astype(np.int16)  # noqa: E731
        share = np.round(weights * 255).astype(int)
        share[np.arange(len(share)), 0] += 255 - share.sum(1)
        attributes = {
            "POSITION": self.attribute(metres(v), True, True),
            "NORMAL": self.attribute(np.round(n * 32767).astype(np.int16), True),
            "TEXCOORD_0": self.attribute(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), True),
            "JOINTS_0": self.attribute(joints.astype(np.uint8)),
            "WEIGHTS_0": self.attribute(share.astype(np.uint8), True),
            "_ZONE": self.attribute(zone.astype(np.uint8)[:, None]),
        }
        # Only shapes that move this part are stored.
        used = [i for i in range(morphs.shape[1]) if np.abs(morphs[:, i]).max() > 4e-4]
        primitive = {"attributes": attributes, "indices": self.index(faces, len(v))}
        if used:
            primitive["targets"] = [{"POSITION": self.attribute(metres(morphs[:, i]), True, True)} for i in used]
        mesh = {"name": name, "primitives": [primitive], "extras": {"targetNames": [morph_names[i] for i in used]}}
        self.meshes.append(mesh)
        self.nodes.append({"name": name, "mesh": len(self.meshes) - 1, "scale": [EXTENT] * 3})

    def save(self, path):
        extensions = ["KHR_mesh_quantization", "EXT_meshopt_compression"]
        document = {
            "asset": {"version": "2.0", "generator": "blipit-legends characters", "copyright": self.notice},
            "extensionsUsed": extensions, "extensionsRequired": extensions,
            "scene": 0, "scenes": [{"nodes": list(range(len(self.nodes)))}],
            "nodes": self.nodes, "meshes": self.meshes, "accessors": self.accessors, "bufferViews": self.views,
            "buffers": [
                {"byteLength": len(self.data)},
                {"byteLength": self.plain, "extensions": {"EXT_meshopt_compression": {"fallback": True}}},
            ],
        }  # fmt: skip
        text = json.dumps(document, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        body = bytes(self.data) + b"\0" * (-len(self.data) % 4)
        total = 12 + 8 + len(text) + 8 + len(body)
        path.write_bytes(
            struct.pack("<III", 0x46546C67, 2, total)
            + struct.pack("<II", len(text), 0x4E4F534A) + text
            + struct.pack("<II", len(body), 0x004E4942) + body
        )  # fmt: skip
        return total
