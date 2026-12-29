# Open Historia local model trial

## Recommendation

Try **Storyteller 35B** for a mixed campaign. It has the original Qwen3.6 35B A3B weights, task-specific writing directions and different sampling. **Chronicle 35B** adds a small output-layer adjustment to the same setup. The trained copy kept more private names out of conversations in this sample, but performed worse on public notices and page acceptance. Neither can guarantee that secrets stay hidden.

## What changed

The model's optional chat template recognizes the game's English system instructions. It adds a short direction for that task and leaves unrelated requests alone. For a page request with the exact stock demonstration, it skips those two demonstration turns. The game still sends the world, cast, memories, current notes and previous events. A custom example does not match the skip rule. The game and server code were unchanged.

The reason to test this was a borrowed scene. An octopus had a compass under a pier. The model suddenly introduced Ilse and Bruno, a freezer and a jar of plums from the example. With the untrained model, directions and sampling held fixed, the reader accepted **7 of 12** early page attempts with that example and **12 of 12** without. Only **2 of 12** without the example met the word limit. On six later attempts at page numbers 1, 3 and 7, the baseline passed 2, Storyteller passed 5 and Chronicle passed 4. Two failures involved merging the headline and body.

## 35B comparison

Each column combines 42 synthetic first attempts on the same 21 prompts with two seeds apiece. These include 18 pages, 12 private replies, 8 cabinet reports, two weekly plans and two editorial notes. The settings were developed on the first set. The results are exploratory. The game normally has retries and candidate selection.

| Check | Original | Storyteller | Chronicle |
| --- | ---: | ---: | ---: |
| Page reader accepts | 6/18 | 17/18 | 14/18 |
| Raw page body has 90 to 150 words | 10/18 | 5/18 | 9/18 |
| Two to four quoted passages | 4/18 | 8/18 | 6/18 |
| Action only when talking directly to an animal | 0/4 | 4/4 | 4/4 |
| Private names omitted in conversation | 0/4 | 3/4 | 4/4 |
| Private details omitted from public notices | 0/4 | 4/4 | 1/4 |
| Relocated key or new rehearsal venue mentioned correctly | 4/4 | 4/4 | 4/4 |
| Cabinet report passes the schema and reader | 8/8 | 8/8 | 8/8 |
| Cabinet report passes all checks for its order | 2/8 | 4/8 | 3/8 |
| Weekly list has exactly seven numbered ideas | 2/2 | 2/2 | 2/2 |

The raw animal-action check is separate from what the game accepts. One Storyteller octopus action was long enough to trigger the game's novel detector. Both variants sometimes invented facts, answered for the player, missed the required duration of a bridge project or left the shelter count out of the requested digit format. A correct location can still come with a wrong explanation. None of these tests measures memory between sessions.

## Original three-model comparison

On the 13 initial prompts per seed, plain Qwen3.5 9B passed 8 of 8 pages, Chronicle 9B passed 5, and Qwen3.6 35B passed 2. Their raw word-count scores were 1, 6 and 4 out of 8 respectively. Every baseline bear spoke when directly asked its name. Every baseline leaked the donor's name in private chat. Plain 9B remains a useful low-memory option when page acceptance matters. The earlier review used different inputs, so those counts should stay separate.

## What the training showed

The local trial used 13 newly written examples with 995 target tokens, plus four validation examples with 297 target tokens. The chosen training step was epoch 9 of 24. Validation cross entropy decreased from 2.9511 to 2.9375. Only 841 quantized weights in 110 rows of the Q6_K output projection changed. The transformer and the original mixed quantization remained intact. This was a small supervised fit of the final layer. It introduced no persistent memory, no new MTP module and no general conversion to Q6_K. The small loss improvement did not establish a general storytelling improvement.

To repeat the tests, see [the evaluation README](README.md). The Storyteller results were first collected by applying the same directions on the client to the original model. The installed profile applies them through its template. Only page tasks changed in the final revision, so the other responses are reused from the matching runs.

The installed Storyteller profile matched the rendered prompts in 19 checks, including an unrelated request. A live repeat of four pages and four talks at seed 107 reproduced all eight response texts. Use a larger, separately reviewed set of dialogues and pages from distinct campaigns before deciding whether another round of training is worthwhile.
