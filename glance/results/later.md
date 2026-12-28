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
