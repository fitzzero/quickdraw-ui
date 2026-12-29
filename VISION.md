# Vision: draw it first, then run the drawing

quickdraw-ui is one language for drawing an interface, and one engine that runs the drawing, on the web today and later on iOS. [README.md](README.md) says what works by now.

## The idea

You and an agent open an empty board and draw an app together. First a line, then a box, then what lies beside it. Soon the board holds every screen with its states, and the back end behind them. You can walk through it like a talk: one step forward, one step back, and the camera goes along.

Nothing of that gets thrown away. The same drawings become the component library, and then the running app. Type, pictures, color, light and depth come last, on a structure everybody has already agreed on. And at every point it stays one canvas that is easy to share, to look around in, and to pull apart into its layers.

**Why it matters:** people skim the long plans that agents write, so people and agents drift apart without noticing. A drawing that both read at a glance closes that gap.

## The words

- **Bones** are structure only: boxes, sizes, nesting, lift, states, flows. For a front end and for a back end. People see a drawing. Agents read and change the same thing as text.
- **Flesh** is everything visual on top: color, type, shape, light, depth, motion. A **skin** is one complete set of it, such as dark, light or a brand.
- **Lift** is how far a box lies above the one it's on. A page can be pulled apart, walked through and flattened again.
- **A step** is one moment of a presentation: a caption, what appears, and what the camera looks at.
- **The lab** shows every piece in bones and in each skin.
- **A player** draws it: WebGL on the web, Metal on iOS. You write a screen once.
- **The HTML twin** is plain HTML with the same words at the same places. It's the first thing on the screen while the app loads, the page a screen reader and "find in page" use, and the backup when there is no WebGL.

## What it must be good at

| Principle          | What it means                                                                | How we know                                                                   |
| ------------------ | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Read at a glance   | An agent understands a drawing without a picture, a person without a manual  | Models of three families answer questions about a drawing from its text alone |
| Drawn once         | One app file runs on web and iOS. A new screen needs no Swift.               | One bundle ships as a web app and as an iOS app                               |
| Fast by default    | Nothing runs while nothing moves. What is off screen or covered is skipped.  | A slow-phone budget that fails CI                                             |
| Smooth             | Things glide to their new place unless a screen says otherwise               | No motion code in ordinary screens                                            |
| Few, typed choices | Color, effects and motion come from short typed lists. No free-form strings. | Types and lint                                                                |
| Easy to see into   | Nesting is depth, so any page can be pulled apart and understood             | Every page of a real app reads well pulled apart                              |
| Shared with agents | The drawing goes to text and back without losing anything                    | A round-trip test on every example, drawings made by hand included            |
| For everybody      | Screen reader, keyboard, zoom and Reduce Motion from the first component     | A real VoiceOver run before a finished app counts as done                     |
| Small              | No React and no CSS framework inside                                         | A size budget in CI                                                           |

## What people dislike about the DOM, and our answer

In the order of the yearly State of CSS, HTML, JS and React surveys. No survey asks about the last two.

| What they dislike                            | Our answer                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Form controls that can't be styled           | We draw our own, with a real field underneath for typing and screen readers                              |
| Every browser is different                   | One engine, and pictures compared in CI                                                                  |
| Too much to know, five ways to do one thing  | Rows, columns and stacks, one way each                                                                   |
| Centering, sizing, positioning               | Three size words: a number, the rest, as big as the content. A box that doesn't fit is an error you see. |
| Theming and contrast                         | One typed theme, contrast checked by lint                                                                |
| Animating size and layout                    | Places are numbers the engine owns, so everything can glide                                              |
| Effects, memo and dependency lists           | A screen is rebuilt from its state, and the engine itself copies what stayed the same                    |
| Styles changed from a distance, z-index wars | No global styles. Depth says what a box lies over.                                                       |
| Styles as strings                            | Typed names only, with one marked way out that lint counts                                               |
| Long lists                                   | Only what is visible gets drawn                                                                          |

**The other half counts just as much: what the DOM gives for free.** The same four things come back in almost every project that left it: screen readers, typing, scrolling and first load. A piece isn't done until it has them too.

## What it is not

- Not a server or a data layer. That's [quickdraw-core](https://github.com/fitzzero/quickdraw). This package works without it.
- Not for marketing and docs pages. Search engines want ordinary HTML there.
- Not a high-fidelity design tool. The limits of the bones are the point: they keep a talk about structure on structure.

## Settled

- **WebGL is the main renderer.** The DOM backup stays basic: no motion, no effects.
- **One shared language for web and iOS,** not a web app and a Swift app.
- **Its own package and version line,** apart from quickdraw-core, because it changes much faster.
- **Engine first, look later.**
- **Full 3D is possible, and most apps won't need it.** Most apps are layers placed in space. But a box can become a solid, lit slab, and a model can climb out of a menu.
- **Solid boxes and models are bodies of our own, with depth.** They stand in the same scene as everything else, and need no library.
- **A drawing is typed code, and a function gives it its data.** No TSX.
- **A screen is rebuilt from its state for each frame in which something changed.** What stayed the same is copied.
- **[quickdraw-starter](https://github.com/fitzzero/quickdraw-starter) is the first app that uses it.**
- **npm gets JavaScript with types,** at each release. This repository stays TypeScript without a build.

## The road

| Stop                    | What you can open                                                                     | It counts when                                                    |
| ----------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1. We draw together     | A board that people and agents draw on at the same time, and step through like a talk | Models of three families understand a drawing from its text alone |
| 2. A whole app in bones | Every page of a real app with its states, on phone and desktop, and its back end      | Nothing gets lost between a drawing and its text                  |
| 3. The library in bones | A lab with every piece and all its states, made from the same drawings                | Each piece works by keyboard and screen reader                    |
| 4. The bones run        | That app in bones, running: sign in, open a chat, send a message, on web and iPhone   | On a slow phone it's as fast as the same app built the usual way  |
| 5. First flesh          | Three looks on the same three screens                                                 | Everything visual is typed, and contrast is checked               |
| 6. A finished app       | Every page, on web and iPhone                                                         | It does everything the usual version does                         |

Stops 1 to 3 are worth having even if no app ever leaves the DOM. At stop 4 the engine has to prove itself before anything goes further.

## Still open

- How much state handling belongs in here, and how much in the app?
- A bundled font or the system's own on iPhone?
- Android and WebGPU: the door stays open, and nothing is planned.
