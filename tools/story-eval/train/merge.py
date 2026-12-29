# Open Historia — applying a fitted Q6_K output head to a new GGUF. AGPL-3.0-or-later (see LICENSE).
"""Only the codes in selected output.weight rows change. Keep scales, metadata and all other bytes."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import tempfile
import time

import gguf
import numpy as np


@contextmanager
def new_file(path):
    """Publish the complete file without replacing an existing path, even in a race."""
    path = Path(path)
    if os.path.lexists(path):
        raise FileExistsError(path)
    stream = tempfile.NamedTemporaryFile(dir=path.parent, suffix=".part", delete=False)
    try:
        with stream:
            yield stream
            stream.flush()
            os.fsync(stream.fileno())
        if os.name == "nt":
            os.rename(stream.name, path)  # Windows rename fails if the target exists.
        else:
            os.link(stream.name, path)
    finally:
        Path(stream.name).unlink(missing_ok=True)


def output_head(model):
    reader = gguf.GGUFReader(model, mode="r")
    head = next((t for t in reader.tensors if t.name == "output.weight"), None)
    if (reader.endianess != gguf.GGUFEndian.LITTLE or head is None or
            head.tensor_type != gguf.GGMLQuantizationType.Q6_K or len(head.shape) != 2):
        raise ValueError("Expected a separate little-endian Q6_K output.weight")
    width, vocab = map(int, head.shape)
    if width % 256 or head.data.shape != (vocab, width // 256 * 210):
        raise ValueError("Unexpected Q6_K row layout")
    start, end = head.data_offset, head.data_offset + head.n_bytes
    if any(t.name != head.name and t.data_offset < end and start < t.data_offset + t.n_bytes
           for t in reader.tensors):
        raise ValueError("Overlapping GGUF tensor data")
    return head


def unpack(rows):
    """Return the signed 6-bit codes and their per-coordinate weight increments."""
    blocks = rows.reshape(-1, 210)
    low = blocks[:, :128].reshape(-1, 2, 2, 32)
    high = blocks[:, 128:192].reshape(-1, 2, 32)
    codes = np.empty((len(blocks), 2, 4, 32), dtype=np.int8)
    for i in range(4):
        lo = (low[:, :, i % 2] >> (4 * (i // 2))) & 15
        hi = (high >> (2 * i)) & 3
        codes[:, :, i] = (lo | (hi << 4)).astype(np.int8) - 32
    scales = blocks[:, 192:208].view(np.int8) * blocks[:, 208:].view("<f2").astype(np.float32)
    return codes.reshape(len(rows), -1), scales.repeat(16, axis=1).reshape(len(rows), -1)


def updated_rows(source, units, scale):
    if not np.isfinite(scale) or not 0 < scale <= 2:
        raise ValueError("Scale must be in (0, 2]")
    codes, steps = unpack(source)
    if codes.shape != units.shape or not np.isfinite(units).all() or np.abs(units).max() > 2:
        raise ValueError("Invalid output-head delta")
    delta = np.rint(units * scale).clip(-2, 2) * (steps != 0)
    new = (codes + delta).clip(-32, 31).astype(np.int8)
    packed = source.copy()
    blocks = packed.reshape(-1, 210)
    values = (new + 32).astype(np.uint8).reshape(-1, 2, 4, 32)
    blocks[:, :128] = (values[:, :, :2] & 15 | values[:, :, 2:] << 4).reshape(-1, 128)
    high = blocks[:, 128:192].reshape(-1, 2, 32)
    high.fill(0)
    for i in range(4):
        high |= (values[:, :, i] >> 4) << (2 * i)
    # Verify both packing and the effective weights with the library's independent decoder.
    decoded = gguf.dequantize(packed, gguf.GGMLQuantizationType.Q6_K)
    if not np.array_equal(decoded, new * steps):
        raise ValueError("Q6_K encoding failed verification")
    return packed, int(np.count_nonzero(new != codes))


def merge(model, checkpoint, out, scale=1.0):
    started = time.monotonic()
    if os.path.lexists(out):
        raise FileExistsError(out)
    with np.load(checkpoint, allow_pickle=False) as saved:
        expected = str(saved["source_sha256"].item())
        rows, units = saved["rows"], saved["units"]
    head = output_head(model)
    if (rows.ndim != 1 or not len(rows) or rows.dtype != np.int64 or rows[0] < 0 or
            rows[-1] >= len(head.data) or not np.all(rows[1:] > rows[:-1])):
        raise ValueError("Invalid output row ids")
    original = head.data[rows]
    updated, changed = updated_rows(original, units, scale)
    if not changed:
        raise ValueError("No changed codes at this scale. Check whether validation chose the base model.")
    touched = np.flatnonzero((updated != original).any(axis=1))
    before, after = hashlib.sha256(), hashlib.sha256()
    size = Path(model).stat().st_size
    with new_file(out) as dest, open(model, "rb") as src:
        def copy_until(offset):
            while src.tell() < offset:
                block = src.read(min(offset - src.tell(), 8 * 1024 * 1024))
                if not block:
                    raise ValueError("Source file is truncated")
                before.update(block)
                after.update(block)
                dest.write(block)

        for index in touched:
            copy_until(head.data_offset + int(rows[index]) * original.shape[1])
            before.update(src.read(original.shape[1]))
            after.update(updated[index])
            dest.write(updated[index])
        copy_until(size)
        if src.read(1) or dest.tell() != size or before.hexdigest() != expected:
            raise ValueError("Source does not match the GGUF used for training")
    return {"file": str(out), "bytes": size, "scale": scale, "changed_rows": len(touched),
            "changed_codes": changed, "source_sha256": expected, "sha256": after.hexdigest(),
            "seconds": round(time.monotonic() - started, 2)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--checkpoint", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--scale", type=float, default=1.0,
                        help="Multiply the fitted update before rounding (1 reproduces validation)")
    print(json.dumps(merge(**vars(parser.parse_args())), indent=2))
