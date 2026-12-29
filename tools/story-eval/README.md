# Local roleplay experiments

See the [trial results and limitations](FINDINGS.md). The installed profiles are `Storyteller 35B` with original weights and `Chronicle 35B` with a trained output layer.

These tools use fictional fixtures and Open Historia's production request builders and readers. They do not load saves, run the game, store conversations in it or change its defaults. Run from the repository root with Node 24. A model request can switch the active model on the local server. Use only during an authorized test window.

## Compare answers

Use an existing OpenAI-compatible loopback endpoint. Set `OH_PLAYTEST_KEY` in the process environment if required. Port 8808 is the local default. Use a separate output file per model, prompt version and run configuration. The runner resumes missing case and seed pairs.

```powershell
node tools/story-eval/run.mjs --model "Qwen3.6-35B-A3B" --out baseline.jsonl
node tools/story-eval/run.mjs --model "Qwen3.6-35B-A3B" --out settings.jsonl --guide --instruct --omitDemo
node tools/story-eval/run.mjs --model "Chronicle 35B" --out copy.jsonl --instruct
node tools/story-eval/run.mjs --model "Storyteller 35B" --out installed.jsonl --instruct
node tools/story-eval/results.mjs baseline.jsonl settings.jsonl copy.jsonl
node --test tools/story-eval/*.test.mjs
```

- The primary run uses seeds 107 and 503. For the independent cases add `--transfer --seeds 811,1237`. For the later page checks add `--pages --seeds 2503,4091`. Use `--only page` to focus on prose.
- `--guide` adds the instructions in [direction.mjs](direction.mjs) to the last request. `--omitDemo` leaves the stock page demonstration out. Both new profiles do this through their installed template, so leave these two switches off for them. The template checks both example messages for an exact match. Different examples and actual dialogue remain intact.
- `--instruct` uses [Qwen's non-thinking defaults](https://huggingface.co/Qwen/Qwen3.6-35B-A3B#best-practices) with the game's task temperatures taking precedence. The baseline also uses non-thinking mode, with a fallback temperature of 0.6. `--repeat` overrides the repetition penalty.
- The tool measures one completion at a time before retries or best-of selection. Page acceptance, raw layout and story checks are separate. A talk passes the reader check when it is usable and does not trigger the game's novel detector. A cabinet answer must meet the schema and pass the event reader. Some checks use words or punctuation as signals. Inspect the JSONL for decisions taken for the player, changed facts, invented details and cut-off replies. Neither a passing check nor a valid JSON form proves continuity.

## Reproduce the small training trial

The Windows extractor uses the installed llama.cpp DLLs at build `f8d1d48fd` and checks their digests before calling the C ABI. The local Python environment used NumPy, gguf 0.19.0 and PyTorch 2.14.0. The commands assume a separate working directory in `$work` and a byte-identical working copy in `$source`. Keep model binaries, JSONL files and caches outside the repository. All paths for outputs should be new.

```powershell
python -B -m unittest discover -s tools/story-eval/train -p "test_*.py"
node tools/story-eval/training-set.mjs "$work/examples.jsonl"
$env:CUDA_VISIBLE_DEVICES = "-1"
$env:OMP_NUM_THREADS = "4"
python -B tools/story-eval/train/extract.py --model $source --input "$work/examples.jsonl" --output "$work/features" --gpu-layers 0 --ctx 4096 --batch-size 512 --verify
python -B tools/story-eval/train/fit.py --model $source --data "$work/features" --out "$work/pilot.npz" --device cpu
python -B tools/story-eval/train/merge.py --model $source --checkpoint "$work/pilot.npz" --out "$work/Chronicle-35B.gguf"
python -c "import gguf,pathlib,sys; pathlib.Path(sys.argv[2]).write_bytes(gguf.GGUFReader(sys.argv[1]).fields['tokenizer.chat_template'].contents().encode())" $source "$work/original.jinja"
node tools/story-eval/template.mjs "$work/original.jinja" "$work/story.jinja"
```

Training uses [13 original examples and four separate validation examples](examples.mjs). Only the final assistant reply and end token are targets. The extractor checks the last hidden vector against native logits with `--verify`. The fit freezes the transformer and all output rows except frequent training tokens. It optimizes full-vocabulary cross entropy with a penalty for changing predictions, evaluates rounded Q6_K codes, and selects by validation loss including epoch zero. A zero-change checkpoint produces no model. The merger checks the source hash and writes a new GGUF, keeping other tensors and metadata intact. Small floating-point differences across hardware can affect rounding.

The installed model uses a separate `--chat-template-file` setting in its own launcher profile. Moving the GGUF alone keeps the trained weights and loses the additional writing directions. The original 35B profile remains independent. The trial has no persistent memory mechanism. The game still supplies every remembered fact.
