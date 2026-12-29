# Open Historia — synthetic CPU tests for output-head adaptation. AGPL-3.0-or-later (see LICENSE).
import hashlib
import tempfile
from pathlib import Path
import unittest

import gguf
import numpy as np
import torch

from fit import examples, fit, freeze, losses
from merge import merge, output_head, unpack, updated_rows


def sample_gguf(path):
    # Nonuniform, signed increments and random codes exercise both planes of every block.
    blocks = np.random.default_rng(12).integers(0, 256, (10, 210), dtype=np.uint8)
    blocks[:, 208:] = np.array([0.0001], dtype="<f2").view(np.uint8)
    blocks[0, 192:208] = 100
    blocks[0, :192] = 0
    writer = gguf.GGUFWriter(path, "qwen35moe")
    writer.add_name("Synthetic")
    writer.add_tensor("token_embd.weight", np.ones((10, 256), np.float32))
    writer.add_tensor("output.weight", blocks, raw_dtype=gguf.GGMLQuantizationType.Q6_K)
    writer.add_tensor("output_norm.weight", np.arange(256, dtype=np.float32))
    writer.write_header_to_file()
    writer.write_kv_data_to_file()
    writer.write_tensors_to_file()
    writer.close()


class TrainTest(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        folder = Path(temp.name)
        self.base = folder / "model.gguf"
        self.data = folder / "data"
        self.data.mkdir()
        self.checkpoint = folder / "head.npz"
        self.out = folder / "adapted.gguf"
        sample_gguf(self.base)
        self.before = self.base.read_bytes()
        self.sample("train", 0)
        self.sample("val-one", 0)

    def sample(self, name, target):
        x = np.zeros((9, 256), np.float16)
        x[:, 3] = np.arange(1, 10)
        np.savez(self.data / name, x=x, y=np.full(len(x), target, np.int32))

    def test_roundtrip_and_code_bounds(self):
        head = output_head(self.base)
        codes, steps = unpack(head.data)
        self.assertTrue(np.array_equal(codes * steps, gguf.dequantize(head.data, head.tensor_type)))
        same, count = updated_rows(head.data, np.zeros_like(steps), 1)
        self.assertEqual(count, 0)
        self.assertTrue(np.array_equal(head.data, same))
        changed, count = updated_rows(head.data, np.full_like(steps, 1.4), 0.5)
        self.assertGreater(count, 0)
        expected = (codes + (steps != 0)).clip(-32, 31) * steps
        self.assertTrue(np.array_equal(expected, gguf.dequantize(changed, head.tensor_type)))

    def test_cached_loss_matches_direct_vocabulary(self):
        head = output_head(self.base)
        x = torch.randn(6, 256, generator=torch.Generator().manual_seed(2)) * 0.1
        y = np.arange(6)
        rows = np.array([1, 4])
        cache = freeze(head, x, y, rows, chunk=3)
        delta = torch.ones((2, 256), requires_grad=True) * 0.02
        ce, kl = losses(x, cache, delta)
        base = x @ torch.from_numpy(gguf.dequantize(head.data, head.tensor_type)).T
        direct = base.clone()
        direct[:, rows] += x @ delta.T
        expected = torch.nn.functional.cross_entropy(direct, torch.from_numpy(y), reduction="none")
        expected_kl = (base.softmax(1) * (base.log_softmax(1) - direct.log_softmax(1))).sum(1)
        torch.testing.assert_close(ce, expected, atol=1e-6, rtol=1e-6)
        torch.testing.assert_close(kl, expected_kl, atol=1e-6, rtol=1e-6)

    def test_trains_reproducibly_and_writes_only_selected_codes(self):
        result = fit(self.base, self.data, self.checkpoint)
        self.assertLess(result["best"]["val_ce"], result["base"]["val_ce"])
        self.assertEqual(result["selected_rows"], 1)
        second = self.checkpoint.with_name("second.npz")
        fit(self.base, self.data, second)
        with np.load(self.checkpoint) as a, np.load(second) as b:
            np.testing.assert_array_equal(a["units"], b["units"])
        done = merge(self.base, self.checkpoint, self.out)
        head = output_head(self.out)
        pos = head.data_offset
        after = self.out.read_bytes()
        self.assertEqual(done["changed_rows"], 1)
        self.assertEqual(done["changed_codes"], 1)
        self.assertEqual(done["sha256"], hashlib.sha256(after).hexdigest())
        self.assertEqual(self.before, self.base.read_bytes())
        self.assertEqual(after[:pos], self.before[:pos])
        self.assertEqual(after[pos + 192:], self.before[pos + 192:])
        x, y, cut, _ = examples(self.data, 256, 10)
        predicted = torch.from_numpy(x[cut:]) @ torch.from_numpy(gguf.dequantize(head.data, head.tensor_type)).T
        ce = torch.nn.functional.cross_entropy(predicted, torch.from_numpy(y[cut:]))
        self.assertAlmostEqual(result["best"]["val_ce"], float(ce), places=5)
        with self.assertRaises(FileExistsError):
            merge(self.base, second, self.base)
        with self.assertRaises(FileExistsError):
            fit(self.base, self.data, self.checkpoint)

    def test_worse_validation_keeps_base_and_refuses_empty_merge(self):
        self.sample("val-one", 2)
        result = fit(self.base, self.data, self.checkpoint)
        self.assertEqual(result["best"]["epoch"], 0)
        with self.assertRaisesRegex(ValueError, "No changed codes"):
            merge(self.base, self.checkpoint, self.out)
        self.assertFalse(self.out.exists())

    def test_mismatched_model_never_published(self):
        fit(self.base, self.data, self.checkpoint)
        other = self.base.with_name("other.gguf")
        other.write_bytes(self.before.replace(b"Synthetic", b"Divergent"))
        with self.assertRaisesRegex(ValueError, "does not match"):
            merge(other, self.checkpoint, self.out)
        self.assertFalse(self.out.exists())
        self.assertFalse(list(self.out.parent.glob("*.part")))

    def test_invalid_data(self):
        self.sample("val-one", -1)
        with self.assertRaisesRegex(ValueError, "Invalid training example"):
            examples(self.data, 256, 10)
        (self.data / "val-one.npz").unlink()
        with self.assertRaisesRegex(ValueError, "separate val-"):
            examples(self.data, 256, 10)


if __name__ == "__main__":
    unittest.main()
