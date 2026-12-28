# What came out

**Passed: A, B, C, D.** Nothing is waived: what a reader only understands with help counts as not passed. Read by claude-small, claude-large, gemini-small, gemini-large.

`bun glance/score.ts` writes this page from the saved answers.

## What a builder has to know

1. **Hand an agent the drawing as it is.** Nobody has to explain the form. At first sight 99.6% of all answers were right with the short text, and 99.8% with typed code.
2. **Take small changes from an agent, never a whole text.** Three of the four models can do both. But Claude's small one once gave back only the part it had changed, and most of that drawing was gone for good. With small changes it lost 2 of 141 things in forty steps, and the others none.
3. **A picture can't stand in for the text.** Claude's models got 90% from pictures, and all ten of their misses are about arrows. The program that asks Gemini takes no pictures.

## The first round: which words win

| Right answers | claude-small | claude-large | gemini-small | gemini-large | All readers | Questions |
| ------------- | ------------ | ------------ | ------------ | ------------ | ----------- | --------- |
| Today's       | 97.1%        | 100.0%       | 100.0%       | 100.0%       | **99.3%**   | 57        |
| Marks         | 98.9%        | 100.0%       | 100.0%       | 100.0%       | **99.7%**   | 120       |
| Blocks        | 91.4%        | 100.0%       | 100.0%       | 99.2%        | **97.6%**   | 120       |
| Typed code    | 99.4%        | 100.0%       | 100.0%       | 100.0%       | **99.9%**   | 120       |

**The base is Marks:** it has 2.1 points more right answers.

| Choice                  | Judged by                         | Marks        | Blocks       | Wins      | Because                                             |
| ----------------------- | --------------------------------- | ------------ | ------------ | --------- | --------------------------------------------------- |
| A: what comes first     | inside, twins, count, kind, words | 124.0 of 124 | 123.0 of 124 | **Marks** | less than 5 answers apart, so the base's words stay |
| B: side by side         | next                              | 71.0 of 72   | 71.7 of 72   | **Marks** | less than 5 answers apart, so the base's words stay |
| C: the rest of the room | grows                             | 28.0 of 28   | 27.0 of 28   | **Marks** | less than 5 answers apart, so the base's words stay |
| D: any number           | many                              | 36.0 of 36   | 34.7 of 36   | **Marks** | less than 5 answers apart, so the base's words stay |
| E: states               | state                             | 48.0 of 48   | 41.3 of 48   | **Marks** | 6.7 more right answers                              |
| F: over something       | over                              | 28.0 of 28   | 27.0 of 28   | **Marks** | less than 5 answers apart, so the base's words stay |
| G: the same part again  | again                             | 23.7 of 24   | 24.0 of 24   | **Marks** | less than 5 answers apart, so the base's words stay |
| H: arrows               | ends, starts, between             | 96.0 of 96   | 96.0 of 96   | **Marks** | less than 5 answers apart, so the base's words stay |

Every reader counts the same: when it reads three times, two right answers are two thirds of one. Words from the other wording only come in with at least 5 more right answers. Today's form wins no kind. The winner is unmixed.

| Three changes in one call        | claude-small | claude-large | gemini-small | gemini-large | All readers |
| -------------------------------- | ------------ | ------------ | ------------ | ------------ | ----------- |
| Today's: done as asked           | 93.3%        | 93.3%        | 86.7%        | 93.3%        | **91.7%**   |
| Today's: the rest is the same    | 100.0%       | 100.0%       | 99.7%        | 100.0%       | **99.9%**   |
| Marks: done as asked             | 88.9%        | 100.0%       | 100.0%       | 100.0%       | **97.2%**   |
| Marks: the rest is the same      | 99.4%        | 100.0%       | 100.0%       | 100.0%       | **99.8%**   |
| Blocks: done as asked            | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| Blocks: the rest is the same     | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| Typed code: done as asked        | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| Typed code: the rest is the same | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |

**Nothing speaks against typed code as the file of a drawing.** It has 99.9% right answers, and Marks 99.7%. After three changes 100.0% of the rest is the same, and in Marks 99.8%. More than 5 points behind in one of the two would be a reason to think again.

| Kind    | Today's   | Marks  | Blocks | Typed code |
| ------- | --------- | ------ | ------ | ---------- |
| inside  | 100.0%    | 100.0% | 100.0% | 100.0%     |
| twins   | 75.0%     | 100.0% | 87.5%  | 100.0%     |
| next    | 99.0%     | 98.6%  | 99.5%  | 99.1%      |
| count   | 100.0%    | 100.0% | 100.0% | 100.0%     |
| ends    | 100.0%    | 100.0% | 100.0% | 100.0%     |
| starts  | 100.0%    | 100.0% | 100.0% | 100.0%     |
| between | 100.0%    | 100.0% | 100.0% | 100.0%     |
| size    | can't say | 100.0% | 100.0% | 100.0%     |
| grows   | 100.0%    | 100.0% | 96.4%  | 100.0%     |
| kind    | can't say | 100.0% | 100.0% | 100.0%     |
| words   | can't say | 100.0% | 100.0% | 100.0%     |
| many    | can't say | 100.0% | 96.3%  | 100.0%     |
| state   | can't say | 100.0% | 86.1%  | 100.0%     |
| scrolls | can't say | 100.0% | 100.0% | 100.0%     |
| over    | can't say | 100.0% | 96.4%  | 100.0%     |
| again   | can't say | 98.6%  | 100.0% | 100.0%     |
| space   | can't say | 100.0% | 100.0% | 100.0%     |

### Notes

- **The reading part was asked more than once,** because two questions had two readings. "Box" is a word of Blocks and of typed code, for the plain ones only, so a small model counted 0 boxes in a list of nine databases. And "which box comes directly after" was followed along the arrows. The older answers are still in the files, but only the last ones count.
- **The one clear choice rests on one model.** Every answer that Blocks lost on states is from Claude's small one. The other three read both wordings equally well.
- **Typed code got its `column` here.** Before, nothing said that a plain box stacks its insides. In back ends only one of ten such answers from Claude's models was right, and most stayed wrong when they were asked alone. Gemini's models never needed the word.
- **Gemini's large model tried to call a tool twelve times,** and only when it saw typed code. That's the reflex of a coding agent and no fault of the form. Those answers were thrown away and asked again.
- **Four of the five changes that today's form misses** come down to one fine point: a number is a height in a column and a width in a row. The readers left it as it was, and a person would call that right.

## The full round: is it good enough

| Limit | What it asks                                                                      | What came out                                |        |
| ----- | --------------------------------------------------------------------------------- | -------------------------------------------- | ------ |
| A     | 90% right with the winner alone, and no reader under 80%                          | 99.6%, the weakest reader 98.7%              | passed |
| B     | never behind HTML by more than 1 point, also only where HTML has words of its own | 99.6% against 99.3%, and 99.6% against 99.1% | passed |
| C     | 95% of a drawing left after ten changes and back, and 18 of the 20 done as asked  | 99.6% left, 19.3 of 20 done                  | passed |
| D     | no kind of question under 80%, over all readers and in each family                | none under 80%                               | passed |

| Right answers             | claude-small | claude-large | gemini-small | gemini-large | All readers | Questions |
| ------------------------- | ------------ | ------------ | ------------ | ------------ | ----------- | --------- |
| The winner                | 98.7%        | 99.7%        | 100.0%       | 100.0%       | **99.6%**   | 130       |
| Typed code                | 99.5%        | 99.7%        | 100.0%       | 100.0%       | **99.8%**   | 130       |
| HTML                      | 97.7%        | 100.0%       | 99.5%        | 100.0%       | **99.3%**   | 130       |
| JSON                      | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  | 116       |
| A picture                 | 83.7%        | 95.9%        |              |              | **89.8%**   | 49        |
| The winner, with its page | 99.2%        | 100.0%       | 100.0%       | 100.0%       | **99.8%**   | 130       |
| No drawing at all         | 0.0%         | 5.4%         | 0.0%         |              | **1.8%**    | 130       |

| Kind    | The winner | Typed code | HTML   | JSON      | A picture | The winner, with its page | No drawing at all |
| ------- | ---------- | ---------- | ------ | --------- | --------- | ------------------------- | ----------------- |
| inside  | 100.0%     | 100.0%     | 100.0% | 100.0%    | 100.0%    | 100.0%                    | 3.7%              |
| twins   | 97.2%      | 99.1%      | 100.0% | 100.0%    | 100.0%    | 100.0%                    | 0.0%              |
| next    | 99.0%      | 99.0%      | 100.0% | 100.0%    | 100.0%    | 100.0%                    | 0.0%              |
| count   | 100.0%     | 100.0%     | 100.0% | 100.0%    | 100.0%    | 100.0%                    | 0.0%              |
| ends    | 100.0%     | 100.0%     | 100.0% | 100.0%    | 71.4%     | 100.0%                    | 4.2%              |
| starts  | 100.0%     | 99.0%      | 100.0% | 100.0%    | 40.0%     | 100.0%                    | 0.0%              |
| between | 100.0%     | 100.0%     | 100.0% | 100.0%    | 100.0%    | 100.0%                    | 8.3%              |
| size    | 100.0%     | 100.0%     | 100.0% | can't say | can't say | 96.4%                     | 0.0%              |
| grows   | 100.0%     | 100.0%     | 98.8%  | can't say | can't say | 100.0%                    | 0.0%              |
| kind    | 100.0%     | 100.0%     | 100.0% | 100.0%    | can't say | 100.0%                    | 8.3%              |
| words   | 100.0%     | 100.0%     | 100.0% | 100.0%    | 100.0%    | 100.0%                    | 0.0%              |
| many    | 100.0%     | 100.0%     | 96.9%  | 100.0%    | can't say | 100.0%                    | 0.0%              |
| state   | 100.0%     | 100.0%     | 100.0% | 100.0%    | can't say | 100.0%                    | 6.3%              |
| scrolls | 100.0%     | 100.0%     | 100.0% | 100.0%    | can't say | 100.0%                    | 0.0%              |
| over    | 100.0%     | 100.0%     | 91.7%  | 100.0%    | can't say | 100.0%                    | 0.0%              |
| again   | 97.6%      | 100.0%     | 100.0% | 100.0%    | can't say | 100.0%                    | 0.0%              |
| space   | 100.0%     | 100.0%     | 100.0% | 100.0%    | can't say | 100.0%                    | 0.0%              |

| Three changes in one call                          | claude-small | claude-large | gemini-small | gemini-large | All readers |
| -------------------------------------------------- | ------------ | ------------ | ------------ | ------------ | ----------- |
| The winner: done as asked                          | 97.2%        | 100.0%       | 100.0%       | 100.0%       | **99.3%**   |
| The winner: the rest is the same                   | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| Typed code: done as asked                          | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| Typed code: the rest is the same                   | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| HTML: done as asked                                | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| HTML: the rest is the same                         | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |
| The winner, as small changes: done as asked        | 88.9%        | 100.0%       | 100.0%       | 100.0%       | **97.2%**   |
| The winner, as small changes: the rest is the same | 100.0%       | 100.0%       | 100.0%       | 100.0%       | **100.0%**  |

| Ten changes and back, one a call                   | claude-small | claude-large | gemini-small | gemini-large | All readers |
| -------------------------------------------------- | ------------ | ------------ | ------------ | ------------ | ----------- |
| The winner, whole: done as asked                   | 65.0%        | 100.0%       | 100.0%       | 100.0%       | **91.3%**   |
| The winner, whole: the rest is the same            | 52.5%        | 100.0%       | 100.0%       | 100.0%       | **88.1%**   |
| The winner, as small changes: done as asked        | 85.0%        | 100.0%       | 100.0%       | 100.0%       | **96.3%**   |
| The winner, as small changes: the rest is the same | 98.6%        | 100.0%       | 100.0%       | 100.0%       | **99.6%**   |

**Nothing speaks against typed code as the file of a drawing.** It has 99.8% right answers, and the winner 99.6%. After three changes 100.0% of the rest is the same, and in the winner 100.0%. More than 5 points behind in one of the two would be a reason to think again.

### Notes

- **Agents should send small changes.** Asked for the whole text twenty times in a row, Claude's small model once gave back only the part it had changed. The rest was gone from then on: 9 of 75 boxes and arrows were left. With small changes it was 74.
- **Three change sentences were replaced after the first calls,** because they misled the small model in every form. "Swap" exchanged the names, a case that no box had was looked for in vain, and "a new box" became a word of the drawing. Six items of the saved paper were changed by hand, and only those drawings were asked again.
- **HTML has no word for what a box covers.** "None", say the small readers of both families, and that counts as wrong. For Gemini these are the only two misses in the whole round.
- **A picture loses its arrows.** Their lines run across other boxes, and small names get misread, such as Tassel for Tessel.
- **Hardly anything can be guessed.** Without a drawing, Claude's small model said that it can't know. The large one got 7 of 130 right, from everyday names such as Stock and Stock table, and called them guesses. Gemini's models reached for a tool to go and look, in 23 of 24 calls, and an answer like that doesn't count. So these calls stay open.
- **Two calls about typed code stay open as well,** for the same reason: Gemini's large model and the largest back end. In its first run it had all twelve answers about that drawing right.
- **Gemini's tokens** hold about 15,000 a call of its program's own text. What came from a cache isn't counted.

## Words that came later

### `example`: words that only the app knows

A drawing with "Ada" in a list looks right, but the real name comes from the app. Three ways to say that were tried with Claude's small model: about 200 calls, for less than 20 cents. A script marked the answers, and each call was a new session without tools.

| What was asked                                    | `text "Ada", example` | `text, example "Ada"` | `text, such as "Ada"` |
| ------------------------------------------------- | --------------------- | --------------------- | --------------------- |
| "What does the second row say when the app runs?" | 78 of 78              | 75 of 78              | 78 of 78              |
| The same with typed code                          | 70 of 72              | 69 of 72              |                       |
| "Draw a list of members", with a first line on it | 74 of 84              | 71 of 84              | 51 of 88              |
| The same, with a line that only names a list      | 91 of 108             | 100 of 109            |                       |
| The same, with a line that says what it's for     | 109 of 111            | 106 of 112            |                       |
| That line as it's on the page now                 | **115 of 116**        |                       |                       |

- **It's a word like `on` and `disabled`.** It comes and goes without touching the words. In small changes the model used it right in 23 of 24 calls: `set Who: example`, `set Rules: not example`. In the last one it forgot one line of four.
- **The line on the page matters more than the word.** When it only had an example from a list, the model left all other words fixed, such as "12 people". It gets that right since the line says what it's for: "whatever only the app knows, such as a name, a number or a time".
- **The one miss that is left** isn't about examples: it drew the rows without `many`.
- **No large model was asked,** because the small one settles it. It's the one that slips, and here it hardly does.

### A menu at its button

`over Home, below More` could always be said, but hardly anybody found it. So the page got one line about it, and Claude's small model was asked before and after that: about 300 calls, each a new session without tools, and a script marked the answers.

| What was asked                                                                    | Without the line | With it      |
| --------------------------------------------------------------------------------- | ---------------- | ------------ |
| "Add a menu that opens right below the button More", and four others like that    | 1 of 20          | **46 of 50** |
| A toast, a dialog, a drawer, and a button at the end of its row                   | 35 of 40         | 39 of 40     |
| Where a menu stands, which edges are in line, and whether it pushes anything down | 30 of 30         | 30 of 30     |

- **Reading never needed it.** Whoever sees `over Home, below More, right` knows what it means.
- **The slip is always the same:** `Menu: below More`, without `over Home`. Of the three wordings that were asked the most, two say what `over` is there for. All three got 29 of 30, so it's the shortest one.
- **It does no harm elsewhere.** Other things on top get a place as before, and none of them stands at a button by mistake.

## What it took

Without the calls that failed. An open call never counts as wrong. These are open: gemini-small 11 of `guess` in the full round, gemini-large 2 of `read typed` and 12 of `guess` in the full round.

| Round | Reader       | Calls answered | Tokens in | Tokens out |
| ----- | ------------ | -------------- | --------- | ---------- |
| first | claude-small | 96 of 96       | 507,747   | 411,720    |
| first | claude-large | 48 of 48       | 195,901   | 51,560     |
| first | gemini-small | 96 of 96       | 2,983,036 | 200,121    |
| first | gemini-large | 48 of 48       | 907,068   | 20,622     |
| full  | claude-small | 282 of 282     | 682,660   | 348,723    |
| full  | claude-large | 282 of 282     | 673,832   | 153,376    |
| full  | gemini-small | 261 of 272     | 6,162,581 | 255,133    |
| full  | gemini-large | 258 of 272     | 2,926,356 | 68,457     |
