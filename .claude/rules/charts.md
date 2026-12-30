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

- **Light and glass have a program of their own** (`src/engine/light-shader.ts`), beside whichever one draws the boxes, and the painter changes between the two (`runAt` in `src/engine/shape.ts`). In software, every pixel goes through a whole program, so with one for both, each box would take twice as long. Both read the same table of places. So whoever changes what a row of it says, such as how something leans, changes both. `browser/light.spec.ts` lays our lines onto finer ones, and looks for beads and gaps.
- **What code draws by itself is a list of shapes of its own** (`src/engine/sketch.ts`), with a place of its own right after those of its part. So it can be drawn anew while everything around it is only copied. That place ends where its box does, and says which place around it cuts it off as well (the eleventh number of a row in `src/engine/places.ts`), because one rectangle can't have both. So whoever copies places takes that number along. Without the engine, the same function writes an SVG (`src/sketch/svg.ts`), and `browser/sketches-picture.spec.ts` lays one onto the other.
- **Light falls on something round by one table of numbers,** `src/engine/round.ts`, for the shader and for the SVG. It only counts how far it is to the brightest spot, because no gradient knows more. `browser/bodies-picture.spec.ts` lays one onto the other. So whoever changes how it looks changes these numbers, and never only one of the two.
- **Where one sees a box, a sketch only hears from `src/sketch/rects.ts`:** in this very picture, with all that is scrolled, and with a row that is on its way. The layout knows where a box is when nothing is scrolled, so nobody hands that on.
- **What stands in space has a camera, and that's one more row in the table of places** (`Places.look`). A sketch gives it to its list (`Shapes.camera`), its points have a height and a depth, and the shader of light brings them onto the page. So while somebody only looks around, no shape is made anew. `src/scene/eye.ts` does the same with numbers, for words and for whoever asks what is below the mouse, and `browser/light.spec.ts` says whether both agree.
- **The words of a chart are boxes of the drawing,** never something that it draws. `src/chart/words.ts` says where each of them stands, and that none lies on another one, nor the value of a lane on its own line. And whoever asks which moment or which lane is below a hand asks `Picture`, which knows where everything was in the last picture (`src/chart/picture.ts`).
- **All ways of a chart are in one place** (`src/chart/ways.ts`), and `src/chart/pose.ts` says with four numbers how it stands on each of them. So a new way changes only these, and can turn around anywhere.
- **What stands in a scene has an order, and no depth buffer.** `src/scene/order.ts` says who is in front of whom. That follows from where the eye stands, and never from the way it looks. `src/scene/aim.ts` says what a ray from there hits first, and each is the test of the other. So nothing in a scene may go through anything else.
- **Each thing in a scene has lists of its own** (`src/scene/kept.ts`), and as long as only the camera moves, these are copied in another order and never made anew. So all sides of a tower are on its list. A sheet with `hasBack` knows where it looks (`src/engine/lights.ts`), and the shader leaves out what looks away. `living.test.ts` counts.
- **Everything on the floor of a scene keeps its place,** and only `src/scene/ground.ts` gives one. It never moves anybody for others, unless there is no other room. How large something is there follows from its number alone (`COVERS`), and never from how well all of them fit, or a full plot would look half free. When nearly nothing is free, the floor is cut into pieces (`src/scene/tiles.ts`).
- **The numbers of an app can be anything,** such as `NaN` from a server. So what a chart or a scene gets goes through its `soundOf` once, by one rule for both (`src/sketch/sound.ts`), and `src/engine/odd.ts` is where `watch` says so.
- **The line of a chart flows over noise, and never over what stands out** (`src/chart/peaks.ts`): a high value stays as high as it was measured, and a gap stays a gap. Whoever changes that holds it against the random days in `peaks.test.ts`.
- **An app can't look into a sketch,** so its inside is no promise. `closed` in `src/engine/sketch.ts` makes one, and a test looks into it with `inside` (`src/sketch/fixture.ts`).
- **What lies behind a page is used through it** (`src/web/behind.ts`): with a hand wherever no box lies in between, and for the keys and a screen reader it has an element of its own on the page. So whatever is new over a page has to be something that `isCovered` finds.
- **How one flies from a page to the next, only `src/sketch/passage.ts` says.** Both ends say where they stand (`Live.stand`), and get from it what one sees of them on the way (`Room.passing`). So neither knows the other, and one can turn around at any moment.
- **A sketch brings along what the browser does for it** (`src/web/kit.ts`). It takes its kit from `#kit`, and `package.json` says which file that is: for the compiler the one that all players share, and wherever it runs the browser's. So `src/sketch` still knows no browser, and an app without a sketch loads nothing of it.
