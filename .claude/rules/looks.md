---
paths:
  - "src/skin/**"
  - "src/flesh/**"
  - "src/solid/**"
  - "garden/**"
  - "src/**/*shader.ts"
  - "src/engine/flesh.ts"
  - "src/web/angles.ts"
  - "src/web/leaning.ts"
  - "browser/garden*"
  - "browser/looks*"
  - "browser/solid*"
  - "browser/turned*"
---

# Looks

Every file in `garden/` is a look: [garden/README.md](../../garden/README.md) says how to add one, and [docs/looks.md](../../docs/looks.md) has the words. `bun run look <name>` says what is still wrong with it.

- **Two draw a look, by one table:** the browser with `src/flesh/css.ts`, and the engine with `src/flesh/shader.ts`. The numbers that both need stand in `src/flesh/numbers.ts`. Whoever changes one changes the other, and `browser/garden-picture.spec.ts` compares them.
- **Two draw the side of a thing as well:** the browser as shadows without any softness (`sideIn` in `src/solid/css.ts`), and the engine in its shader. One sees the HTML first, so nothing may jump in when the engine takes over. Whoever changes `SIDE` in `src/solid/shader.ts` changes `colorOf` in `src/solid/css.ts`, and the same test compares them.
- **The box of a slider shows nothing itself.** The look of what one sees in there is `Cell.slide`, and what that is while a skin says nothing about a `slider`, only `src/skin/slider.ts` says.
- **Nothing imports `src/flesh` but a look,** and `src/solid` only one with things. Everything else asks `skin.flesh?.` (`src/engine/flesh.ts`), so an app in `bones` loads none of it. `src/web/loads.test.ts` counts.
- **An app downloads the text of a shader as it stands there,** with each remark and each space at the beginning of a line. So what there is to say about it stands above the text.
- **On the way from one look to another, each box is as far as it is by itself** (`src/flesh/change.ts`): in a wave, whatever is further from the press begins later. Words, and boxes without a color, go with the box that they lie on, so one can read them. What the first look still needs stands beside the store of letters for that long (`keep` in `src/web/painter.ts`): on a phone, the letters of two looks have no room in there.
- **What comes toward a hand does so in the finished picture** (`src/solid/raise.ts`). It gets a place of its own there, and so does all that is on it. So no box is laid out or drawn anew while something leans, and that also works on the way from one look to another.
- **What leans or stands at an angle does so twice, with the same numbers:** in the picture, and as an element (`src/web/leaning.ts`, and `turnedRule` in `src/solid/turned.ts`). Light on it does the same, so whoever changes how something leans changes `src/engine/light-shader.ts` as well. And whoever measures where a box is has to lay it flat for that: [player.md](player.md) says how.
- **Whoever changes `larger` in `src/skin/skin.ts`** changes `src/engine/grow.ts` and `src/twin/ahead.ts` as well: [twin.md](twin.md).
