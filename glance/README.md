# The glance test

**Does an agent understand a drawing from its text alone, at first sight?** This test asks models, and their answers settle the words of the language. It needs no engine, and an app can't import it.

**They do.** Four models of two families read it right in 99.6% of their answers, without any explanation. [RESULTS.md](RESULTS.md) has the numbers, [docs/short-text.md](../docs/short-text.md) the words that came out of it, and [LANGUAGE.md](LANGUAGE.md) why it's these.

## How it works

- **Twelve drawings** lie in `drawings/`, each as a neutral tree: pages of an app, back ends, and solid boxes in space.
- **A script writes each one in every form.** From the same tree it makes questions ("Which box is Head directly inside of?"), changes ("Make Details wider: 340 in place of 300.") and the right answers to both.
- **A model gets one drawing in one form.** Every call is a new session without tools, and nothing explains the form.
- **A script marks the answers,** so nobody's opinion is part of a score.

## The forms

The same small page three times. **Marks** puts the name first and everything about a box on its line:

```
Chats: screen, 390 x 844
  "New chat": button
  List: rest, scrolls
    Chat row: 72 high, many, only in filled
    Hint: text "No chats yet.", only in empty
  Ask: over Chats, middle
    Topic: field "Chat title"

New chat -> Ask: opens
```

**Blocks** puts first what a box is. States, arrows and what lies on top get lines of their own:

```
screen Chats: 390 x 844
  button "New chat"
    -> Ask: opens
  box List: takes the rest, scrolls
    state filled
      each Chat row: 72 high
    state empty
      text Hint "No chats yet."
  over it
    box Ask: middle
      field Topic "Chat title"
```

**Typed code** is the same drawing in TypeScript. It doesn't compete for the words: it's what a drawing is kept as in a repository, because the compiler refuses a wrong word there. The short text is for the board and for talking. A box that holds others is a `row` or a `column` here, so nobody has to know a default. `box` holds nothing. What the screen says stands in brackets: `button("New chat")`. Without them, code gives the words.

```ts
import { box, button, column, drawing, field, screen, text } from "./draw";

export default drawing({
  Chats: screen.wide(390).high(844)({
    "New chat": button("New chat").to("Ask", "opens"),
    List: column.rest.scrolls.states({
      filled: {
        "Chat row": box.many.high(72),
      },
      empty: {
        Hint: text("No chats yet."),
      },
    }),
    Ask: column.over("Chats").at("middle")({
      Topic: field("Chat title"),
    }),
  }),
});
```

They are held against the form the language had before, HTML as a developer writes it, JSON as whiteboards store it, and a picture.

## The rounds

| Round   | What it settles                                                    | What it asks                                                                                    |
| ------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `1`     | which words win                                                    | six drawings, each with 20 questions and three changes                                          |
| `mixed` | whether a winner that takes words from both is as good as its base | the questions of round 1 once more                                                              |
| `2`     | whether the winner is good enough                                  | all twelve drawings, 130 questions, three changes each, and ten changes and back on two of them |

Round 2 also asks about the winner with a page that explains it, and without any drawing, to see what can be guessed. The winner passes when all of this holds, without its page:

- **A.** At least 90% right over all readers, and no reader under 80%.
- **B.** Never more than 1 point behind HTML, also only where HTML has words of its own.
- **C.** After ten changes and back, 95% of the drawing is left, and 18 of the 20 were done as asked.
- **D.** No kind of question under 80%, over all readers and in each family.

Nothing is waived: what a reader only understands with help counts as not passed. All these rules are in `verdict.ts`.

**Typed code** is asked the same in both rounds, to find a reason against it: more than 5 points behind the short text over all readers, in reading or in what is left after a change.

## Run it

```bash
bun glance/check.ts                                # everything that needs no model, in about a minute
bun glance/run.ts --round 1 --family claude --dry  # what the round asks, and about how many tokens it takes
bun glance/run.ts --round 1 --family claude        # asks, for a minute. Start it again until nothing is open
bun glance/run.ts … --only "^read .* 1$"           # only the calls whose name fits, to read a few answers first
bun glance/score.ts                                # marks the answers and writes RESULTS.md
bun glance/score.ts --wrong 20                     # also prints 20 answers that were marked wrong
```

- **You need** `rsvg-convert` for the pictures, and the program of the family you ask, signed in: `claude`, or `agy` for Gemini.
- **`private-names.txt`** has the names that may not get into this public repository. The names are private themselves, so git ignores the file, and without it the check fails. Write one name a line, under `[everywhere]` for the whole folder or under `[asked]` for drawings and prompts only.
- **CI** checks the types and the lint of this folder, and never asks a model. It doesn't have that list, so `check.ts` runs by hand.
- **Two machines** can ask one family each, because every reader has a file of its own. `results/<round>/asked.json` has the questions, the same for both.
- **When a prompt changes,** its saved answers don't count any more, and the runner asks again by itself. Nobody has to delete a line.
- **Try a new sentence on the small models first,** a handful of calls with `--only`, and read what comes back. One with two readings costs a whole round.
- **Before you believe a table,** read 20 answers that were marked wrong. If more than two look right to you, the question or the marking is at fault. Put it right and run `score.ts` again. The answers stay.

## A later change to the language takes this test too

1. A change swaps words. The language keeps its 15 constructs, and gets no conditions and no loops.
2. For the short text, copy `marks.ts` into `ours.ts`, and change the words there and on its page. Typed code has its words in `draw.d.ts`, `typed.ts` and `parse.ts`. Get `check.ts` green.
3. Run round 2 for every family. It only asks what the change touches.
4. The change goes in when the four limits hold and typed code isn't more than 5 points behind.

## The files

| File                                                                            | What is in it                                                                                                                      |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `tree.ts`, `drawings/`                                                          | the neutral tree, and the twelve drawings                                                                                          |
| `marks.ts`, `blocks.ts`, `words.ts`                                             | the two wordings, and what they share. `PAGE` explains each one on a page                                                          |
| `ours.ts`                                                                       | the winner of round 1: Marks, with all its words                                                                                   |
| `draw.d.ts`, `typed.ts`, `parse.ts`                                             | typed code: its words, how it's written, and how it's read. TypeScript's own parser takes it apart, and it never runs              |
| `today.ts`, `html.ts`, `json.ts`, `picture.ts`, `measure.ts`                    | the forms they are held against                                                                                                    |
| `ask.ts`, `change.ts`, `ops.ts`, `pick.ts`                                      | questions, changes, small changes, and which ones a round asks                                                                     |
| `calls.ts`, `prompts.ts`, `readers.ts`, `runner.ts`, `store.ts`, `traces.ts`    | the calls of a round, what they say, who gets them, what is kept, and what never is: an address, a path, an id                     |
| `rescue.ts`, `mend.ts`                                                          | what can still be read of an answer with a slip in it: a forgotten bracket or tag costs one line, not everything behind it         |
| `judge.ts`, `compare.ts`, `answers.ts`, `collect.ts`, `verdict.ts`, `report.ts` | the marking, the rules and the tables                                                                                              |
| `run.ts`, `score.ts`, `check.ts`, `checks/`                                     | the three programs, and what the check looks at                                                                                    |
| `LANGUAGE.md`                                                                   | why the language has these words                                                                                                   |
| `results/`, `RESULTS.md`                                                        | the questions and the answers of each round, notes, what a builder has to know, and the page that `score.ts` writes from all of it |
