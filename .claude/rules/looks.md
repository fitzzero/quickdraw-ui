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

- **A skin's dark side holds colors only,** and the twin keeps sizes and colors in style sheets of their own. So nothing moves when the light changes, or when the engine takes over.
- **Two draw a look, by one table:** the browser with `src/flesh/css.ts`, and the engine with `src/flesh/shader.ts`. The numbers that both need stand in `src/flesh/numbers.ts`. Whoever changes one changes the other, and `browser/garden-picture.spec.ts` compares them.
- **The colors by which one tells things apart are calculated** (`src/skin/apart.ts`), and a test holds every look in `garden/` against that, also for whoever has red-green color blindness. So nobody changes one of them by eye.
- **Nothing imports `src/flesh` but a look,** and `src/solid` only one with things. Everything else asks `skin.flesh?.` (`src/engine/flesh.ts`), so an app in `bones` loads none of it. `src/web/loads.test.ts` counts.
- **An app downloads the text of a shader as it stands there,** with each remark and each space at the beginning of a line. So what there is to say about it stands above the text.
- **On the way from one look to another, each box has a part of its own** (`src/flesh/change.ts`). Without `from` it's the same for all, and in a wave it follows from how far a box is from where somebody has pressed. Words, and boxes without a color, go with the box that they lie on (`under`), so one can read them. What the first look still needs is kept for that long: a copy of its shapes, and its letters beside the store (`keep` in `src/web/painter.ts`), because on a phone those of two looks have no room in there.
- **What comes toward a hand does so in the finished picture** (`src/solid/raise.ts`). It gets a place of its own there, and so does all that is on it. So no box is laid out or drawn anew while something leans, and it also works on the way from one look to another. There, each box goes on from how far it had come in the last picture (`came` in `src/web/picture.ts`).
- **Its element goes along** (`src/web/leaning.ts`), or one would press what isn't there. So whoever measures where a box is does that inside of `atRest`, or of `flat` when a row that glides has to stay where one sees it.
- **A panel at an angle stands like that in the style sheet** (`turnedRule` in `src/solid/turned.ts`), before any code comes. `raise.ts` does the same in the picture, with the same numbers, and what a hand does comes on top. The class `flat` lays all of it flat. So whoever asks the browser where something is does that inside of `lying` (`src/web/angles.ts`), and `atRest` and `flat` do so by themselves.
- **Two draw the side of a thing as well:** the browser as shadows without any softness (`sideIn` in `src/solid/css.ts`), and the engine in its shader. One sees the HTML first, so nothing may jump in when the engine takes over. Whoever changes `SIDE` in `src/solid/shader.ts` changes `colorOf` as well, and `browser/garden-picture.spec.ts` compares them.
- **Every file in `garden/` is a look,** and by being there it gets all its tests. [garden/README.md](../../garden/README.md) says how to add one, and [docs/looks.md](../../docs/looks.md) has the words.
