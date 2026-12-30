---
paths:
  - "src/sketch/**"
  - "src/chart/**"
  - "src/scene/**"
  - "src/engine/light*.ts"
  - "src/engine/places.ts"
  - "src/engine/round.ts"
  - "src/engine/sketch.ts"
  - "src/web/behind.ts"
  - "src/web/kit.ts"
  - "src/web/sketched.ts"
  - "demo/charts/**"
  - "demo/harbour/**"
  - "browser/bodies*"
  - "browser/charts*"
  - "browser/light*"
  - "browser/scene*"
  - "browser/sketch*"
---

# Charts and scenes

What an app can do with them stands in [docs/charts.md](../../docs/charts.md) and [docs/scenes.md](../../docs/scenes.md).

## Whatever code draws

- **An app can't look into a sketch,** so its inside is no promise. `closed` in `src/engine/sketch.ts` makes one, and a test looks into it with `inside` (`src/sketch/fixture.ts`).
- **What a browser does for a sketch comes along with it** through `#kit` (`src/web/kit.ts`). So `src/sketch` knows no browser, and an app without a sketch loads nothing of it.
- **It's a list of shapes of its own,** with a place of its own right after those of its part. So it can be drawn anew while everything around it is only copied. That place also says which one around it cuts it off (the eleventh number of a row in `src/engine/places.ts`), so whoever copies places takes that number along.
- **Two draw it:** the engine, and without that the same function as an SVG (`src/sketch/svg.ts`). `browser/sketches-picture.spec.ts` lays one onto the other. How light falls on something round, both take from the numbers in `src/engine/round.ts`. So whoever changes how that looks changes these, and never only one of the two, and `browser/bodies-picture.spec.ts` compares them.
- **Light and glass have a program of their own** (`src/engine/light-shader.ts`), beside whichever one draws the boxes, and both read the same table of places. So whoever changes what a row of it says, such as how something leans, changes both. `browser/light.spec.ts` lays our lines onto finer ones, and looks for beads and gaps.
- **Where one sees a box, a sketch only hears from `src/sketch/rects.ts`:** in this very picture, with all that is scrolled, and with a row that is on its way. The layout knows where a box is when nothing is scrolled, so nobody hands that on.
- **What stands in space has a camera, and that's one more row in the table of places** (`Places.look`). So while somebody only looks around, no shape is made anew. `src/scene/eye.ts` does the same sum as the shader of light, for words and for whoever asks what is below the mouse, and `browser/light.spec.ts` says whether both agree.
- **What lies behind a page is used through it** (`src/web/behind.ts`), wherever no box lies in between. So whatever is new over a page has to be something that `isCovered` finds.
- **How one flies from a page to the next, only `src/sketch/passage.ts` says.** Both ends say where they stand (`Live.stand`), and get from it what one sees of them on the way (`SketchRoom.passing`). So neither knows the other, and one can turn around at any moment.
- **The numbers of an app can be anything,** such as `NaN` from a server. So what a chart or a scene gets goes through its `soundOf` once, by one rule for both (`src/sketch/sound.ts`), and `src/engine/odd.ts` is where `watch` says so.

## A chart

- **Its words are boxes of the drawing,** never something that it draws. `src/chart/words.ts` says where each of them stands, and that none lies on another one, nor the value of a lane on its own line. And whoever asks which moment or which lane is below a hand asks `Picture`, which knows where everything was in the last picture (`src/chart/picture.ts`).
- **All that can be on its way in a chart is in one place** (`src/chart/ways.ts`), such as the turn to the front, and `src/chart/pose.ts` says with four numbers how it stands meanwhile. So a new way changes only these two, and can turn around anywhere.
- **Its line flows over noise, and never over what stands out** (`src/chart/peaks.ts`): a high value stays as high as it was measured, and a gap stays a gap. Whoever changes that holds it against the random days in `src/chart/peaks.test.ts`.

## A scene

- **What stands in it has an order, and no depth buffer.** So nothing in there may go through anything else. `src/scene/order.ts` says who is in front of whom: that follows from where the eye stands, and never from the way it looks. `src/scene/aim.ts` says what a ray from there hits first, and each is the test of the other.
- **While only the camera moves, no shape is made anew.** Each thing has lists of its own (`src/scene/kept.ts`), and these are only copied in another order. So all sides of a tower are on its list, and the shader leaves out what looks away (`hasBack` in `src/engine/lights.ts`). `src/scene/living.test.ts` counts.
- **Everything on its floor keeps its place,** and only `src/scene/ground.ts` gives one. It never moves anybody for others, unless there is no other room. How large something is there follows from its number alone (`COVERS`), and never from how well all of them fit, or a full plot would look half free.
