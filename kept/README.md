# Boards that must open

Somebody has stored a board, and years later another version of this package opens it. So these boards stay here as they are, and each version has to read them. [`scripts/keep.test.ts`](../scripts/keep.test.ts) asks for it.

| Folder          | Who has written it                                                                       |
| --------------- | ---------------------------------------------------------------------------------------- |
| `2026.12.1`     | That release. It knew no `example`, `disabled`, `on`, `lines` or `from the end`          |
| `2026.12.2`     | That release. It knew no walks                                                           |
| `1`, `2` and on | The version with this number: `KNOWS` in [`src/board/stored.ts`](../src/board/stored.ts) |

Each file is a board: what a server has stored (`start`), what that means, where the pins of its threads are, and all strokes that led there. `used.json` is one that two people and an agent have drawn, with remarks and a walk. `by-hand.json` has something in it that nobody can read. The others are the drawings of that version. And `words.json` has all that a board or a stroke can say with this number, as our own types have it.

## When you add a word

A word, a kind of change, a field of a remark: whatever a stored board or a stroke can say after your change, and couldn't before. The test is red then, because `words.json` doesn't have it.

1. **Raise `KNOWS` by one** in `src/board/stored.ts`. An older version leaves boards with a higher number alone, so it never stores one without your word.
2. **Say it in a stroke** at the end of [`scripts/keep/used.ts`](../scripts/keep/used.ts), with the new number.
3. **Run `bun run keep`.** That writes the new folder.

The same goes when a word stays, but the short text says it in another way. And it goes for a name that can be one from now on, and couldn't until then: an older version refuses that box, with all that is in it.

What stands beside the text, such as `n`, `done`, `since`, `moved` and `runs`, never gets another shape. A page that is older than its board still reads all of that, to hand over what somebody has drawn on it. **Never change a folder that has been in a release,** and never take a word away: somebody has a board with it.
