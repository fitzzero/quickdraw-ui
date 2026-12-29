Whatever a pull request changes for an app stands in a file of its own here, `<short-name>.md`, with the lines for the changelog. `bun run changes` puts them all into [CHANGELOG.md](../CHANGELOG.md) when somebody cuts a release, and gives that release its number.

- **Something new, or a fix:** `- **What it is.** What changes for an app.` With only such lines, 0.3.1 comes after 0.3.0, and an app takes it without a look.
- **It asks something of an app:** one more line, `- **To change:** what somebody writes now, and what they wrote before.` Then it's 0.4.0, and no app gets that by itself.

It asks something when an app that worked before has to change, or somebody has to look at it: its code doesn't compile any more, the same code does something else, or a server has to come first.
