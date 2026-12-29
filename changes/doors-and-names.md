- **Every name that an app can import is a promise from now on.** There are 245, and `docs/names.md` has each of them, with its door. Before, there were 295, because our own workshop was among them. What [our starter](https://github.com/fitzzero/quickdraw-chat) borrows from the inside of a board is in `/unstable`, which promises nothing.
- **`watch` says why a page stays blank:** a number where text belongs, a value that nobody gives, an array without `each`, an element without a height, or a second page in one document. It also says why nobody can use something, such as a field without `onType`. Each thing comes once, with its box and what to do.
- **Every mistake in a drawing names its box,** also when two of its words don't go together, such as `.wide(20).wide(30)`. All of them come at once.
- **A list can have a name for whoever can't see it:** `{ ...each(dishes, DishRow), says: "Dishes" }`. Without it, it's called like its box, as before.
- **A board without a server can be kept:** `alone()` has a `start()` with the whole board as plain data.
- **`write` also gives the style sheets of a page as data:** `sheets`, beside `head`.
- **New pages in `docs/`:** several pages with addresses (`pages.md`), data from a server that can fail to come (`data.md`), several languages (`languages.md`), and whoever can't see the page (`accessibility.md`). `docs/looks.md` has one look for several drawings, `docs/board.md` how to keep a board, and `docs/short-text.md` the way from a board into a file.
- **What you get and give has a name,** so an app can make `.d.ts` files: `Alone`, `Answer`, `Answered` and `Span` from `/board`, `Lines` from `/bones`, `Rect` from `/web/board`, `Sheet` from `/twin`.
- **To change: the name of a box begins with a capital letter in typed code.** Small letters are for the words of `fill`, because more of those come with time. The compiler names each box, and `drawing` throws the same sentence where there are no types. On a board and in short text, nobody has to change anything. `writeCode` makes `Save` out of `save`, and `addressInCode(tree, "Home.save")` says how whatever else points to it calls it then.
- **To change: some names mean one thing only now.** The compiler finds each of them:

  | Door         | Before                      | Now                                                            |
  | ------------ | --------------------------- | -------------------------------------------------------------- |
  | `/draw`      | `Rows`, `Screen`            | `Each`, `EmptyScreen`. An app's `Screen` is still in `/engine` |
  | `/bones`     | `Answer`                    | `ChangedTree`                                                  |
  | `/board`     | `Wrong`                     | `WrongLine` in `/bones`                                        |
  | `/web`       | `Options`, `How`, `Place`   | `PlayOptions`, `ShowOptions`, `PagePlace`                      |
  | `/web/board` | `Options`                   | `BoardOptions`                                                 |
  | `/web/try`   | `Try`, `Place`              | `TryOptions`, `TryPlace`                                       |
  | `/lab`       | `looksAsText`, `LookAsText` | `statesAsText`, `StateAsText`                                  |

- **To change: some calls take and give something else.** But for the first and the last one, the compiler says so:

  | Before                                         | Now                                                               |
  | ---------------------------------------------- | ----------------------------------------------------------------- |
  | `board.look("all")`                            | `board.look("")`                                                  |
  | `tryPage(element, { cover: 60 })`              | `tryPage(element, { cover: { top: 60 } })`                        |
  | `page.show(tree, to)` of `tryPage`             | `page.show(tree, { to })`                                         |
  | `looksAsText(drawings, "Home", "phone")`       | `statesAsText(drawings, "Home", { on: "phone" })`                 |
  | `writeCode(tree, "./draw")`                    | `writeCode(tree, { from: "./draw" })`                             |
  | `onToggle(on)` where your code calls it itself | `onToggle?.(on)`: with `null`, nobody can turn a switch right now |
  | `Checks` that you have written yourself        | `watch(says)`                                                     |
  | `look=empty` in an address of the lab          | `state=empty`                                                     |

- **To change: what only our own code used is gone.** For the first line, change the import. If you miss something of the others, [tell us what for](https://github.com/fitzzero/quickdraw-ui/issues):

  | Door           | Gone                                                                                                                                                                                                                                                                      |
  | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `/board`       | Now in `/unstable`: `Copy`, `fit`, `follow`, `followBeside`, `layPage`, `newRuler`, `now`, `numberOf`, `pathOf`, `rectOf`, and the types `BoardRuler`, `Laid`, `Means`, `States`, `Widths`                                                                                |
  | `/board`       | `backOf`, `canHold`, `clear`, `clipHere`, `clipNote`, `clipOf`, `cut`, `doneOf`, `drop`, `firstWords`, `followStep`, `freeName`, `land`, `MAX_BOARD_LETTERS`, `MAX_PAGE_BOXES`, `nowSince`, `pasted`, `pictureOf`, `steady`, `takeBack`, `wrongTreeSize`, and their types |
  | `/engine`      | All but `open`, `Opened`, `Screen` and `Setter`                                                                                                                                                                                                                           |
  | `/bones`       | `equal`, `insideOf`, `KINDS`, `needs`, `partOf`, `PLACES`, `resolve`, `SIDES`, `sitsAt`, and their types                                                                                                                                                                  |
  | `/twin`        | `choices`, `colors`, `hands`, `sample`, `sizes`, and their types                                                                                                                                                                                                          |
  | `/web`         | `createPlayer`, `Player`                                                                                                                                                                                                                                                  |
  | `/web/letters` | All of it                                                                                                                                                                                                                                                                 |
  | Others         | `isSame` and `NoPicture` of `/checks`, `Full` of `/skin`, `Follow` of `/web/try`                                                                                                                                                                                          |
