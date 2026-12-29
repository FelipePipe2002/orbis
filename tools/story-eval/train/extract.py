# Open Historia — training feature extraction. AGPL-3.0-or-later (see LICENSE).
"""Cache frozen Qwen3.6-35B-A3B final-layer features for fitting a new LM head.

Windows x64, NumPy and the CUDA llama.cpp build at f8d1d48fd. Read-only GGUF
access. No server, generation, external tokenizer or model-supplied Python.
Each JSONL row supervises *only* the last assistant reply, including im_end.
"""
import argparse
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
import time

import numpy as np


WIDTH = 2048
VOCAB = 248320
END = 248046
DLL_DIR = Path(r"C:\AI\llama.cpp-cuda")
# The C API passes structs by value. Refuse unknown binaries before using that ABI.
LIBRARIES = {
    "llama.dll": "555911d44ec46c5f5dab5a256f93d3f6cc61b1d49cbfdc541a25f708950d8653",
    "ggml.dll": "83ec90180c00849ab72496c82c34455d1e6e8fb2181270c7a3b20bfad817ed49",
}
TEMPLATE = "e84f32a23fdda27689f868aa4a1a5621f41133e51a48d7f3efcbea2839574259"


def fields(kind, names):
    return [(n, kind) for n in names.split()]


# https://github.com/ggml-org/llama.cpp/blob/f8d1d48fd/include/llama.h
P, I, U, F, B = C.c_void_p, C.c_int32, C.c_uint32, C.c_float, C.c_bool


class ModelParams(C.Structure):
    _fields_ = (
        fields(P, "devices tensor_buft_overrides")
        + fields(I, "n_gpu_layers split_mode load_mode lazy_mode main_gpu")
        + fields(P, "tensor_split progress_callback progress_callback_user_data kv_overrides")
        + fields(B, "vocab_only check_tensors use_extra_bufts no_host no_alloc load_mtp")
    )


class ContextParams(C.Structure):
    _fields_ = (
        fields(U, "n_ctx n_batch n_ubatch n_seq_max n_rs_seq n_outputs_max n_outputs_max_per_seq")
        + fields(I, "n_threads n_threads_batch ctx_type rope_scaling_type pooling_type attention_type flash_attn_type")
        + fields(F, "rope_freq_base rope_freq_scale yarn_ext_factor yarn_attn_factor yarn_beta_fast yarn_beta_slow")
        + fields(U, "yarn_orig_ctx")
        + fields(P, "cb_eval cb_eval_user_data")
        + fields(I, "type_k type_v")
        + fields(C.c_size_t, "moe_cache_size")
        + fields(F, "moe_cache_cpu_share")
        + fields(P, "kv_offload_dir abort_callback abort_callback_data")
        + fields(B, "embeddings offload_kqv no_perf op_offload swa_full kv_unified")
        + fields(P, "samplers")
        + fields(C.c_size_t, "n_samplers")
        + fields(P, "ctx_other")
    )


class Batch(C.Structure):
    _fields_ = fields(I, "n_tokens") + fields(P, "token embd pos n_seq_id seq_id logits")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def bind(folder):
    """Bind the pinned DLLs. This function neither initializes a device nor loads a model."""
    if os.name != "nt" or C.sizeof(P) != 8:
        raise RuntimeError("This extractor requires 64-bit Windows")
    for name, expected in LIBRARIES.items():
        if digest(folder / name) != expected:
            raise RuntimeError(f"Unexpected {name}. Check the C ABI against llama.cpp f8d1d48fd.")
    ggml = C.CDLL(str(folder / "ggml.dll"))
    ggml.ggml_backend_load_all_from_path.argtypes = [C.c_char_p]
    ggml.ggml_backend_load_all_from_path.restype = None
    lib = C.CDLL(str(folder / "llama.dll"))
    signatures = {
        "backend_init": (None,), "backend_free": (None,),
        "supports_gpu_offload": (B,),
        "model_default_params": (ModelParams,), "context_default_params": (ContextParams,),
        "model_load_from_file": (P, C.c_char_p, ModelParams), "model_free": (None, P),
        "model_get_vocab": (P, P), "vocab_n_tokens": (I, P), "vocab_eos": (I, P),
        "model_n_embd_nextn": (I, P), "model_chat_template": (C.c_char_p, P, C.c_char_p),
        "init_from_model": (P, P, ContextParams), "free": (None, P),
        "tokenize": (I, P, C.c_char_p, I, P, I, B, B),
        "get_memory": (P, P), "memory_clear": (None, P, B),
        "set_embeddings_nextn": (None, P, B, B),
        "get_embeddings_nextn": (C.POINTER(F), P),
        "get_logits": (C.POINTER(F), P),
        "decode": (I, P, Batch),
    }
    for name, (result, *args) in signatures.items():
        fn = getattr(lib, "llama_" + name)
        fn.argtypes, fn.restype = args, result
    return ggml, lib


class FrozenModel:
    def __init__(self, args):
        self.args = args
        self.ctx = self.model = self.lib = self.dll_path = None

    def __enter__(self):
        folder = self.args.dll_dir.resolve(strict=True)
        if os.name != "nt":
            raise RuntimeError("This extractor requires Windows")
        self.dll_path = os.add_dll_directory(str(folder))
        try:
            self.ggml, lib = bind(folder)
            # GGML calls LoadLibraryW directly. Its plugins must find the
            # bundled CUDA and OpenMP runtimes even from another working dir.
            old_path = os.environ.get("PATH")
            try:
                os.environ["PATH"] = str(folder) + os.pathsep + (old_path or "")
                self.ggml.ggml_backend_load_all_from_path(str(folder).encode())
            finally:
                if old_path is None:
                    os.environ.pop("PATH", None)
                else:
                    os.environ["PATH"] = old_path
            lib.llama_backend_init()
            self.lib = lib
            if self.args.gpu_layers and not lib.llama_supports_gpu_offload():
                raise RuntimeError("GPU backend unavailable. Check the CUDA DLLs or set --gpu-layers 0.")
            mp = lib.llama_model_default_params()
            mp.n_gpu_layers = self.args.gpu_layers
            self.model = lib.llama_model_load_from_file(str(self.args.model.resolve()).encode(), mp)
            if not self.model:
                raise RuntimeError("GGUF load failed. If out of VRAM, lower --gpu-layers.")
            self.vocab = lib.llama_model_get_vocab(self.model)
            template = lib.llama_model_chat_template(self.model, None)
            if (not self.vocab or lib.llama_model_n_embd_nextn(self.model) != WIDTH
                    or lib.llama_vocab_n_tokens(self.vocab) != VOCAB or lib.llama_vocab_eos(self.vocab) != END
                    or hashlib.sha256(template or b"").hexdigest() != TEMPLATE):
                raise ValueError("Unexpected vocabulary, width or chat template. Use the original Qwen3.6-35B-A3B GGUF.")
            cp = lib.llama_context_default_params()
            cp.n_ctx, cp.n_batch, cp.n_ubatch = self.args.ctx, self.args.batch_size, self.args.batch_size
            cp.pooling_type = 0  # NONE
            cp.attention_type = 0  # CAUSAL
            cp.n_outputs_max = 1
            self.ctx = lib.llama_init_from_model(self.model, cp)
            if not self.ctx:
                raise RuntimeError("Context allocation failed. Reduce --gpu-layers or --batch-size.")
            # qwen35moe.cpp:258-272 always exposes post-RMSNorm h_nextn before
            # cropping to the token rows needed for logits. No MTP weights needed.
            lib.llama_set_embeddings_nextn(self.ctx, True, False)
            return self
        except BaseException:
            self.close()
            raise

    def close(self):
        if self.ctx:
            self.lib.llama_free(self.ctx)
        if self.model:
            self.lib.llama_model_free(self.model)
        if self.lib:
            self.lib.llama_backend_free()
        if self.dll_path:
            self.dll_path.close()
        self.ctx = self.model = self.lib = self.dll_path = None

    def __exit__(self, *_):
        self.close()

    def tokenize(self, text):
        data = text.encode("utf-8")
        result = np.empty(len(data) + 8, dtype=np.int32)
        count = self.lib.llama_tokenize(self.vocab, data, len(data), result.ctypes.data, len(result), False, True)
        if count <= 0:
            raise RuntimeError(f"Tokenization failed ({count})")
        return result[:count]

    def reset(self):
        memory = self.lib.llama_get_memory(self.ctx)
        if not memory:
            raise RuntimeError("Missing recurrent model memory")
        self.lib.llama_memory_clear(memory, True)

    def decode(self, tokens):
        # One sequence. llama_decode assigns consecutive positions. Request only
        # the last logit row, while the unmasked NextN buffer holds all features.
        batch = Batch(len(tokens), tokens.ctypes.data)
        status = self.lib.llama_decode(self.ctx, batch)
        if status:
            raise RuntimeError(f"llama_decode returned {status}")
        data = self.lib.llama_get_embeddings_nextn(self.ctx)
        if not data:
            raise RuntimeError("No post-norm hidden vectors returned by llama.cpp")
        return np.ctypeslib.as_array(data, shape=(len(tokens), WIDTH))

    def verify_last(self, x):
        import gguf
        from merge import output_head

        ptr = self.lib.llama_get_logits(self.ctx)
        if not ptr:
            raise RuntimeError("Expected one logit row from the last decode")
        logits = np.ctypeslib.as_array(ptr, shape=(VOCAB,))
        # Include high-probability candidates, the stop token and tokens
        # sampled uniformly from across the vocabulary, independent of the target.
        ids = np.unique(np.r_[np.arange(0, VOCAB, 997), np.argpartition(logits, -16)[-16:], END])
        head = output_head(self.args.model)
        weights = gguf.dequantize(head.data[ids], head.tensor_type)
        relative, peak = check_projection(x, weights, logits[ids])
        print(f"Verified {len(ids)} actual logits, relative RMS {relative:.5g}, peak error {peak:.5g}", flush=True)


def check_projection(x, weights, reference):
    # llama.cpp may internally quantize the activation for its Q6_K dot
    # product. Allow small numeric differences from the offline FP32 product.
    projected = weights @ x.astype(np.float32)
    error = projected - reference
    peak = float(np.max(np.abs(error)))
    span = float(np.std(reference))
    relative = float(np.sqrt(np.mean(error ** 2))) / max(span, 1e-6)
    if not np.isfinite(relative) or span < 1e-6 or relative > 0.06:
        raise RuntimeError(f"Hidden state does not reproduce the logits (relative RMS {relative:.5g}, peak {peak:.5g})")
    return relative, peak


def render(messages):
    """Text-only branch of the pinned GGUF template, enable_thinking=false."""
    if not isinstance(messages, list) or len(messages) < 2:
        raise ValueError("Expected messages ending in a user and assistant pair")
    parts = []
    for i, message in enumerate(messages):
        role, content = message["role"], message["content"]
        if role not in ("user", "assistant") and not (i == 0 and role == "system"):
            raise ValueError("Only a leading system message and user/assistant turns are supported")
        if not isinstance(content, str) or not content.strip() or re.search(r"<\||</?think>", content):
            raise ValueError("Expected non-empty text without special tokens or reasoning tags")
        if message.get("tool_calls") or message.get("reasoning_content"):
            raise ValueError("Tool calls and reasoning are outside the training format")
        parts.append(f"<|im_start|>{role}\n{content.strip()}<|im_end|>\n")
    if messages[-1]["role"] != "assistant" or messages[-2]["role"] != "user":
        raise ValueError("Expected a final user and assistant pair")
    prompt = "".join(parts[:-1]) + "<|im_start|>assistant\n<think>\n\n</think>\n\n"
    return prompt, messages[-1]["content"].strip() + "<|im_end|>"


def extract(model, prompt, answer, batch_size, ctx):
    prefix, y = model.tokenize(prompt), model.tokenize(answer)
    if not len(prefix) or len(y) < 2 or y[-1] != END:
        raise ValueError("Expected an answer ending with the Qwen im_end token")
    # The last prompt position predicts the first answer token. The last
    # answer position predicts im_end. The target is never visible to itself.
    inputs = np.concatenate((prefix, y[:-1]))
    if len(inputs) > ctx:
        raise ValueError(f"{len(inputs)} inputs exceed --ctx {ctx}. No truncation was applied.")
    model.reset()
    x = np.empty((len(y), WIDTH), dtype=np.float16)
    first = len(prefix) - 1
    for start in range(0, len(inputs), batch_size):
        batch = inputs[start:start + batch_size]
        features = model.decode(batch)
        keep = max(first, start)
        if keep < start + len(batch):
            x[keep-first:start+len(batch)-first] = features[keep-start:]
    if not np.isfinite(x).all() or not x.any(axis=1).all():
        raise RuntimeError("Invalid or empty hidden vectors")
    return x, y


def cached(path, key):
    if not path.exists():
        return False
    with np.load(path, allow_pickle=False) as data:
        if str(data["key"]) != key:
            raise ValueError(f"Different example or model already cached at {path}. Choose a fresh output directory.")
        x, y = data["x"], data["y"]
        if (x.dtype != np.float16 or y.dtype != np.int32 or x.shape != (y.size, WIDTH)
                or y.ndim != 1 or y.size < 2 or y[-1] != END or not np.isfinite(x).all()):
            raise ValueError(f"Invalid feature cache {path}")
    return True


def save(path, x, y, key):
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix=".tmp", delete=False) as stream:
        tmp = Path(stream.name)
    try:
        with tmp.open("wb") as f:
            np.savez(f, x=x, y=y, key=key)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def run(args, factory=FrozenModel):
    from contextlib import ExitStack
    args.output.mkdir(parents=True, exist_ok=True)
    model_hash = digest(args.model)
    model = None
    seen = set()
    with args.input.open(encoding="utf-8-sig") as records, ExitStack() as stack:
        for line, text in enumerate(records, 1):
            if not text.strip():
                continue
            row = json.loads(text)
            name = row["id"]
            if (not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}", name)
                    or name.casefold() in seen or Path(name + ".npz").is_reserved()):
                raise ValueError(f"Invalid or duplicate example ID at line {line}")
            seen.add(name.casefold())
            path = args.output / (name + ".npz")
            prompt, answer = render(row["messages"])
            key = hashlib.sha256(json.dumps(["qwen36-final-v1", model_hash, prompt, answer]).encode()).hexdigest()
            if cached(path, key):
                print(f"{line} {name} cached", flush=True)
                continue
            if model is None:
                model = stack.enter_context(factory(args))
                verify = getattr(args, "verify", False)
            started = time.monotonic()
            x, y = extract(model, prompt, answer, args.batch_size, args.ctx)
            if verify:
                model.verify_last(x[-1])
                verify = False
            save(path, x, y, key)
            print(f"{line} {name} {len(y)} targets {time.monotonic()-started:.2f}s", flush=True)
    if not seen:
        raise ValueError("No examples found")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--model", type=Path, required=True)
    cli.add_argument("--input", type=Path, required=True)
    cli.add_argument("--output", type=Path, required=True)
    cli.add_argument("--dll-dir", type=Path, default=DLL_DIR)
    cli.add_argument("--gpu-layers", type=int, default=30)
    cli.add_argument("--ctx", type=int, default=8192)
    cli.add_argument("--batch-size", type=int, default=256)
    cli.add_argument("--verify", action="store_true",
                     help="Check the first freshly extracted final vector against sampled native logits before writing.")
    args = cli.parse_args()
    if not (-1 <= args.gpu_layers <= 99 and 1 <= args.batch_size <= args.ctx <= 262144):
        cli.error("Check --gpu-layers (-1 through 99), --batch-size and --ctx (at most 262144)")
    run(args)


if __name__ == "__main__":
    main()
