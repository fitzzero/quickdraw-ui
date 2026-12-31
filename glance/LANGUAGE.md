# Why the language has these words

A drawing says the same in two notations: as typed code, whose words live in `src/draw`, and as short text. [docs/short-text.md](../docs/short-text.md) has all of them side by side.

Here they were fifteen. The last one is a step of a presentation, such as `step "The phone first": show Phone, look at Phone`. This test hasn't asked about it, and nothing reads it yet. `drawings/one-chat.ts` is what the models read, but for the import and two boxes: "My message" shows its text now, and a member's row is as high as a finger needs.

## Why these words

- **Marks won against Blocks,** the other wording, with all of its words. Only one choice was clear: states. In Blocks they have a line of their own, `state empty`, and Claude's small model took it for a box. The other three models read both wordings equally well. So apart from states, the words of Blocks would do as well.
- **`row` and `column` in typed code** came out of the first round. Nothing said that a plain box stacks its insides, and in back ends Claude's models mostly put them side by side. Gemini's never needed the word. Now nobody has to guess. The short text shows it by its lines.
- **`example` is a word like `on`,** because it comes and goes without touching the words. Said as `example "Ada"`, it read a bit worse, and models drew less with `such as "Ada"`.
- **`6 lines` and `up to 5 lines`** were read right at first sight by a small model, and written right as well. They're one fact, so a field never says both.
- **A menu has a line on the page, with an example.** Without it, Claude's small model wrote `Menu: below More` and forgot that it lies `over Home`: right in 1 of 20 answers, and with the line in 46 of 50.
- **`placed` came later, with charts,** and nobody has asked the models about it yet. It's a word like `on`, without any number, because only code knows the place.
- **`table` came later as well,** with the pages of real apps. A small model has seen it, on 27 December 2026: it read the word right without any help, and with the two lines on the page it also wrote such a table right. The questions in this folder don't ask about it yet, so there are no numbers, and none of the larger models has seen it. It's one word at the box around the rows, and there is none for a cell: rows stay rows, and a column is whatever stands at the same place in each. So whoever doesn't know the word still reads right what stands in which row. How wide a column is stands in the head, in words that every box has anyway: `60 wide` and `rest`.
- **`for`, `takes` and `only in wrong` came with forms.** The questions in this folder don't ask about them yet either. A small model has seen them twice, on 27 and 30 December 2026, a few times each. Without any help, it read right what a label and a mistake are for, when one sees the mistake, and what somebody can type into a field that `takes postcode` or `takes job title`. With the lines on the page, it wrote five of six whole forms without a slip, and in the sixth, each label stood in the line of its field. When the page only spoke of "the parts of an address", it wrote `takes street address`. So now it names them. And in three of ten answers it added a mistake without saying where. So such a text goes below its field by itself.
- **`choice` came after them, for one out of a list.** A small model has seen it on 30 December 2026. Without any help, all of ten answers saw "Choose a size" there at first. Eight said that a press opens sizes to choose from, and two that the text doesn't tell. Nobody took it for a button, or for several things to tick. With the line on the page, 11 of 12 forms had the size of a shirt as a `choice`, with its label. With the page from before, all four could only draw a `field`. A country was a `choice` in three of seven, and else a `field` that `takes country`, and both are right. So nobody needed the word of HTML, which is `select`.
- **Open `choice` (`row`, `column`, `several`) and `tick` came next,** on 31 December 2026. Five small models without any help read `Size: choice "Small", "Medium", "Large", row` and `column` as all answers open in sight to pick one, `several` as picking any number of them, and `tick "Packed", on` as a checkbox that is checked. With the lines on the page, both small and large models wrote them without a slip.
- **Both read equally well.** The short text is the shortest, and typed code takes a quarter more tokens. HTML takes twice as many, and JSON four times.

## What a reader needs to be told

Nothing. No kind of question needs the page: with it 99.8% of the answers are right, and without it 99.6%. But an agent that writes should get it with its first drawing.

**Where a small model still slips:** Claude's did now and then, and Gemini's never. When it added a box in the short text, it sometimes forgot to say `row`. When two boxes had the same name, it named the screen instead of the box around. And a whole text that it gave back once lost everything it hadn't changed. That's what the small changes are for.

[RESULTS.md](RESULTS.md) has the numbers.
