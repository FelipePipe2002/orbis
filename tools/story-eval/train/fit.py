# Open Historia — fitting sparse Q6_K output-head corrections. AGPL-3.0-or-later (see LICENSE).
"""Fit the final projection on cached, post-normalization hidden states aligned to next-token targets."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import time

os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")

import gguf
import numpy as np
import torch

from merge import new_file, output_head, unpack


def examples(folder, width, vocab):
    train, validation = [], []
    digest = hashlib.sha256()
    for path in sorted(Path(folder).glob("*.npz")):
        with np.load(path, allow_pickle=False) as record:
            x, y = record["x"], record["y"]
        if (x.ndim != 2 or not len(x) or x.shape[1] != width or y.shape != (len(x),)
                or x.dtype.kind != "f" or not np.isfinite(x).all() or y.dtype.kind not in "iu"
                or y.min() < 0 or y.max() >= vocab):
            raise ValueError(f"Invalid training example {path}")
        digest.update(path.name.encode())
        digest.update(x.tobytes())
        digest.update(y.tobytes())
        split = validation if path.stem.startswith("val-") else train
        split.append((x.astype(np.float32), y.astype(np.int64)))
    if not train or not validation:
        raise ValueError("Need training examples and separate val-*.npz files")
    x, y = [np.concatenate(items) for items in zip(*(train + validation))]
    return x, y, sum(len(labels) for _, labels in train), digest.hexdigest()


def freeze(head, x, y, rows, chunk):
    """Cache the entire vocabulary's normalizer. Frozen rows can share one probability bin."""
    def weights(ids):
        array = gguf.dequantize(head.data[ids], head.tensor_type)
        return torch.as_tensor(array, device=x.device)

    vocab = len(head.data)
    logits = x @ weights(rows).T
    frozen = np.setdiff1d(np.arange(vocab), rows, assume_unique=True)
    rest = torch.full((len(x),), -torch.inf, device=x.device)
    for offset in range(0, len(frozen), chunk):
        scores = x @ weights(frozen[offset:offset + chunk]).T
        rest = torch.logaddexp(rest, scores.logsumexp(1))
    full = torch.cat([logits, rest[:, None]], dim=1)
    target = (x * weights(y)).sum(1)
    base_nll = full.logsumexp(1) - target
    lookup = np.full(vocab, len(rows), dtype=np.int64)
    lookup[rows] = np.arange(len(rows))
    return base_nll, full.log_softmax(1), torch.as_tensor(lookup[y], device=x.device)


def losses(x, cache, delta):
    """Full-vocabulary cross entropy and KL(base || adapted) without the frozen GEMM."""
    base_nll, log_probs, labels = cache
    shift = torch.nn.functional.pad(x @ delta.T, (0, 1))
    log_z = (log_probs + shift).logsumexp(1)
    ce = base_nll + log_z - shift.gather(1, labels[:, None]).squeeze(1)
    kl = log_z - (log_probs.exp() * shift).sum(1)
    return ce, kl


def optimize(x, cache, cut, codes, steps, epochs, rate, kl_weight):
    # Full batches, no shuffling. Only the training examples provide gradients.
    # Straight-through rounding evaluates the actual integer codes on every step.
    train_cache = tuple(a[:cut] for a in cache)
    latent = torch.zeros_like(steps)
    baseline = cache[0]
    best = latent.clone()
    chosen = 0
    curve = [{"epoch": 0, "train_ce": baseline[:cut].mean().item(),
              "val_ce": baseline[cut:].mean().item(), "val_kl": 0.0, "changed_codes": 0}]
    if not torch.isfinite(baseline).all():
        raise ValueError("Non-finite base predictions")
    for epoch in range(1, epochs + 1):
        units = latent.detach().requires_grad_(True)
        discrete = (codes + units.round()).clamp(-32, 31) - codes
        delta = (units + (discrete - units).detach()) * steps
        ce, kl = losses(x[:cut], train_cache, delta)
        objective = (ce + kl_weight * kl).mean() + 0.05 * units.square().mean()
        grad, = torch.autograd.grad(objective, units)
        if not torch.isfinite(grad).all():
            raise ValueError("Training produced a non-finite gradient")
        # Normalize each row's step, tempering rows with very little evidence.
        peak = grad.abs().amax(1, keepdim=True)
        norm = peak.clamp_min((peak.max() * 0.05).clamp_min(1e-12))
        latent = (latent - rate * grad / norm).clamp(-2, 2)
        # A row's RMS budget is 0.12 quantization steps. At most 5.76% of
        # its coordinates can cross the 0.5 threshold before rounding.
        latent /= (latent.square().mean(1, keepdim=True).sqrt() / 0.12).clamp_min(1)
        applied = ((codes + latent.round()).clamp(-32, 31) - codes) * steps
        ce, kl = losses(x, cache, applied)
        result = {"epoch": epoch, "train_ce": ce[:cut].mean().item(),
                  "val_ce": ce[cut:].mean().item(), "val_kl": kl[cut:].mean().item(),
                  "changed_codes": torch.count_nonzero(applied).item()}
        curve.append(result)
        if result["changed_codes"] and result["val_ce"] < curve[chosen]["val_ce"]:
            chosen, best = epoch, latent.clone()
    return best.cpu().numpy(), chosen, curve


def fit(model, data, out, device="cpu", epochs=24, rate=0.2, max_rows=256,
        min_count=2, kl_weight=1.0, chunk=4096):
    start = time.monotonic()
    if os.path.lexists(out):
        raise FileExistsError(out)
    if (min(epochs, max_rows, min_count, chunk) < 1 or not 0 < rate <= 1
            or kl_weight < 0 or not np.isfinite(kl_weight)):
        raise ValueError("Invalid training parameters")
    torch.use_deterministic_algorithms(True)
    torch.manual_seed(0)
    head = output_head(model)
    width, vocab = map(int, head.shape)
    states, y, cut, data_sha = examples(data, width, vocab)
    # Rank by training count only. Ties use token ID order.
    counts = np.bincount(y[:cut], minlength=vocab)
    ranked = np.argsort(-counts, kind="stable")[:min(max_rows, vocab - 1)]
    rows = np.sort(ranked[counts[ranked] >= min_count]).astype(np.int64)
    if not len(rows):
        raise ValueError("No training label meets the frequency threshold")
    with open(model, "rb") as stream:
        source_sha = hashlib.file_digest(stream, "sha256").hexdigest()
    x = torch.as_tensor(states, device=device)
    cache = freeze(head, x, y, rows, chunk)
    codes, steps = [torch.as_tensor(a, dtype=torch.float32, device=device) for a in unpack(head.data[rows])]
    units, chosen, curve = optimize(x, cache, cut, codes, steps, epochs, rate, kl_weight)
    summary = {"source_sha256": source_sha, "data_sha256": data_sha, "train_tokens": cut,
               "validation_tokens": len(y) - cut, "selected_rows": len(rows),
               "device": device, "torch": str(torch.__version__), "epochs": epochs, "rate": rate,
               "max_rows": max_rows, "min_count": min_count, "kl_weight": kl_weight, "chunk": chunk,
               "base": curve[0], "best": curve[chosen], "seconds": round(time.monotonic() - start, 2)}
    with new_file(out) as stream:
        np.savez_compressed(stream, source_sha256=source_sha, rows=rows, units=units,
                            metrics=json.dumps({**summary, "curve": curve}, allow_nan=False))
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True, help="Directory containing *.npz and val-*.npz")
    parser.add_argument("--out", type=Path, required=True, help="New checkpoint path outside the data folder")
    parser.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    parser.add_argument("--epochs", type=int, default=24)
    parser.add_argument("--rate", type=float, default=0.2, help="Maximum gradient step in Q6_K code units")
    parser.add_argument("--max-rows", type=int, default=256)
    parser.add_argument("--min-count", type=int, default=2)
    parser.add_argument("--kl-weight", type=float, default=1.0)
    parser.add_argument("--chunk", type=int, default=4096, help="Frozen vocabulary rows per matrix multiply")
    print(json.dumps(fit(**vars(parser.parse_args())), indent=2))
