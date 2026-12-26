// How the parts of a board look that are HTML: the bar, the field and a few words. They stand in a shadow root,
// so no style sheet of an app gets in, and none of these gets out.

/** So far the bar stays away from the edges of the window, and its buttons from its own. */
export const EDGE = 8;
export const PAD = 4;
/** And so far each part of it from the next one. */
export const APART = 11;
export const STYLE = `
:host { display: block; }
.board {
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  position: relative; width: 100%; height: 100%; overflow: hidden; outline: 0;
  font: 14px/20px system-ui, sans-serif; color: var(--ink); background: var(--ground);
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent; overscroll-behavior: none; container-type: size;
}
canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
.gauge { position: absolute; width: 0; height: 0; overflow: hidden; visibility: hidden; }
.gauge div { position: relative; }
.bar, .choose {
  position: absolute; padding: ${PAD}px; border-radius: 14px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.bar { display: flex; left: max(${EDGE}px, 50% - 400px); bottom: calc(12px + env(safe-area-inset-bottom)); }
.part { display: flex; }
.part:not(:empty) + .part { margin-left: ${(APART - 1) / 2}px; padding-left: ${(APART - 1) / 2}px; border-left: 1px solid var(--edge); }
.part:empty { display: none; }
button {
  all: unset; box-sizing: border-box; display: flex; flex: none; align-items: center; gap: 7px; height: 36px;
  padding: 0 10px; border-radius: 10px; cursor: pointer; white-space: nowrap;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
button span { overflow: hidden; text-overflow: ellipsis; }
button.name { width: 164px; min-width: 92px; }
button.name span { font-weight: 600; }
button[aria-disabled="true"] { color: color-mix(in srgb, var(--ink) 35%, transparent); cursor: default; }
button[aria-pressed="true"] { background: color-mix(in srgb, var(--hand) 22%, transparent); color: var(--hand); }
button:focus-visible { outline: 2px solid var(--hand); outline-offset: -2px; }
svg {
  flex: none; width: 20px; height: 20px; fill: none; stroke: currentcolor; stroke-width: 1.7;
  stroke-linecap: round; stroke-linejoin: round;
}
.choose {
  box-sizing: border-box; bottom: calc(100% + ${EDGE}px); overflow-y: auto; overscroll-behavior: contain;
  display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
}
.choose button {
  flex-direction: column; justify-content: center; gap: 4px; width: auto; height: 56px; padding: 0 2px;
  font-size: 12px; line-height: 16px;
}
.choose button span { display: block; max-width: 100%; }
@media (hover: hover) {
  button:hover:not([aria-disabled="true"]) { background: color-mix(in srgb, var(--hand) 14%, transparent); }
}
textarea {
  position: absolute; left: 0; top: 0; box-sizing: border-box; margin: 0; padding: 0 6px; border: 0;
  outline: 2px solid var(--hand); border-radius: 6px; background: var(--raised); color: var(--ink);
  font-family: inherit; resize: none; overflow: hidden; white-space: nowrap;
  user-select: text; -webkit-user-select: text; caret-color: var(--hand);
}
textarea.sentence { font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }
textarea::placeholder { color: var(--soft); opacity: 0.8; }
.others { position: absolute; inset: 0; pointer-events: none; }
.pointer, .tag { position: absolute; left: 0; top: 0; }
.pointer, .pill { display: flex; }
.pointer > svg { width: 16px; height: 18px; fill: var(--own); stroke: var(--raised); stroke-width: 1.4; }
.pill {
  align-items: center; gap: 4px; max-width: 160px; box-sizing: border-box; padding: 0 7px; border-radius: 9px;
  background: var(--own); color: var(--raised); font-size: 12px; font-weight: 600; line-height: 18px;
}
.pill span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pill svg { width: 10px; height: 10px; fill: currentcolor; stroke: none; }
.pointer .pill { margin: 13px 0 0 -4px; }
.tag { transform: translate(-100%, calc(-100% - 5px)); }
[hidden] { display: none; }
.hint {
  position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); width: max-content;
  max-width: 86%; text-align: center; font-size: 17px; line-height: 27px; color: var(--soft); pointer-events: none;
}
.ring {
  position: absolute; left: -38px; top: -38px; width: 76px; height: 76px; box-sizing: border-box;
  border: 3px solid var(--hand); border-radius: 50%; pointer-events: none; animation: close 0.28s 0.1s both;
}
.ring.done { background: color-mix(in srgb, var(--hand) 16%, transparent); animation: none; }
@keyframes close { from { opacity: 0; scale: 1.7; } to { opacity: 0.75; scale: 1; } }
.say {
  position: absolute; left: 50%; top: calc(12px + max(var(--cover), env(safe-area-inset-top)));
  transform: translateX(-50%);
  width: max-content; max-width: min(520px, 86%); padding: 7px 13px; border-radius: 10px; text-align: center;
  background: var(--ink); color: var(--raised); pointer-events: none; opacity: 0; transition: opacity 0.18s;
}
.say.on { opacity: 1; }
@media (pointer: coarse) {
  button { height: 46px; }
}
@container (max-width: 760px) {
  .bar { left: ${EDGE}px; bottom: calc(8px + env(safe-area-inset-bottom)); }
  button { height: 46px; width: 44px; padding: 0; justify-content: center; }
  button span { display: none; }
  button.name { width: 92px; min-width: 44px; padding: 0 6px; }
  button.name span { display: block; }
  button.name svg { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .say { transition: none; }
  .ring:not(.done) { visibility: hidden; }
}
`;
