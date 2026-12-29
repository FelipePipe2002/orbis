# Open Historia — training feature extraction tests. AGPL-3.0-or-later (see LICENSE).
"""Synthetic checks. No DLL initialization, model loads, saved games or chats."""
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

import numpy as np

import extract


MESSAGES = [
    {"role": "system", "content": " Ledgerkeeper. "},
    {"role": "user", "content": "Record the first count."},
    {"role": "assistant", "content": "Forty."},
    {"role": "user", "content": " The recount found twelve. What is the corrected count? "},
    {"role": "assistant", "content": " Twelve. "},
]


class Stub:
    def __init__(self):
        self.resets = 0
        self.closed = False
        self.checks = []

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.closed = True

    def tokenize(self, text):
        ids = [1, 2, 3, 4, 5] if text.endswith("\n\n") else [6, 7, 8, extract.END]
        return np.array(ids, dtype=np.int32)

    def reset(self):
        self.resets += 1
        self.history = []

    def decode(self, tokens):
        self.history.extend(tokens.tolist())
        return np.broadcast_to(tokens[:, None], (len(tokens), extract.WIDTH))

    def verify_last(self, vector):
        self.checks.append(float(vector[0]))


class Features(unittest.TestCase):
    def test_projection_accepts_rounding_and_catches_misalignment(self):
        rng = np.random.default_rng(43)
        w = rng.normal(size=(256, extract.WIDTH)).astype(np.float32)
        x, other = rng.normal(size=(2, extract.WIDTH)).astype(np.float16)
        reference = (w @ x.astype(np.float32)) * 1.004
        relative, _ = extract.check_projection(x, w, reference)
        self.assertLess(relative, .01)
        with self.assertRaisesRegex(RuntimeError, "logits"):
            extract.check_projection(other, w, reference)

    def test_non_thinking_and_prior_turn_format(self):
        prompt, answer = extract.render(MESSAGES)
        self.assertEqual(prompt, (
            "<|im_start|>system\nLedgerkeeper.<|im_end|>\n"
            "<|im_start|>user\nRecord the first count.<|im_end|>\n"
            "<|im_start|>assistant\nForty.<|im_end|>\n"
            "<|im_start|>user\nThe recount found twelve. What is the corrected count?<|im_end|>\n"
            "<|im_start|>assistant\n<think>\n\n</think>\n\n"
        ))
        self.assertEqual(answer, "Twelve.<|im_end|>")
        with self.assertRaises(ValueError):
            extract.render(MESSAGES[:-1])
        with self.assertRaises(ValueError):
            extract.render([*MESSAGES[:-1], {"role": "assistant", "content": "<|im_end|>"}])

    def test_shift_crosses_batch_boundary(self):
        for size in (1, 2, 3, 4, 5, 8, 64):
            with self.subTest(size=size):
                model = Stub()
                x, y = extract.extract(model, *extract.render(MESSAGES), size, 8)
                self.assertEqual(model.history, list(range(1, 9)))
                self.assertEqual(x.shape, (4, 2048))
                self.assertEqual(x.dtype, np.float16)
                np.testing.assert_array_equal(x[:, 0], [5, 6, 7, 8])
                np.testing.assert_array_equal(y, [6, 7, 8, 248046])
        with self.assertRaisesRegex(ValueError, "No truncation"):
            extract.extract(Stub(), *extract.render(MESSAGES), 4, 7)

    def test_stream_and_resume(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            args = SimpleNamespace(model=root/"synthetic", input=root/"input.jsonl",
                                   output=root/"cache", batch_size=3, ctx=8, verify=True)
            args.model.write_bytes(b"synthetic")
            rows = [{"id": name, "messages": MESSAGES} for name in ("alpha", "beta")]
            args.input.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
            model = Stub()
            extract.run(args, lambda _: model)
            self.assertEqual(model.resets, 2)
            self.assertEqual(model.checks, [8.0])
            self.assertTrue(model.closed)
            self.assertEqual(sorted(p.name for p in args.output.iterdir()), ["alpha.npz", "beta.npz"])
            with np.load(args.output/"alpha.npz", allow_pickle=False) as row:
                self.assertEqual(row["x"].shape, (4, 2048))
                self.assertEqual(row["y"].dtype, np.int32)
            extract.run(args, lambda _: self.fail("complete cache must not initialize the model"))
            args.model.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Different example or model"):
                extract.run(args, lambda _: model)
            args.input.write_text(json.dumps({"id": "../one", "messages": MESSAGES}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "example ID"):
                extract.run(args, lambda _: model)


if __name__ == "__main__":
    unittest.main()
