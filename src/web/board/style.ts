// How the parts of a board look that are HTML: the bar, the field and a few words. They stand in a shadow root,
// so no style sheet of an app gets in, and none of these gets out.

/** So far the bar stays away from the edges of the window, and its buttons from its own, as the style says. */
export const EDGE = 8;
export const PAD = 4;
/** And so far each part of it from the next one, along with the line between them. */
export const APART = 11;
/** In a window that is less wide, bubbles stand right above the bar. */
export const NARROW = 640;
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
.paper { display: none; }
@media print {
  .board { background: #fff; }
  .board > :not(.paper) { display: none !important; }
  .paper { display: block; position: static; width: 100%; height: 100%; object-fit: contain; }
}
.gauge {
  position: absolute; top: max(var(--cover), env(safe-area-inset-top)); width: 0; height: 0;
  overflow: hidden; visibility: hidden;
}
.gauge div { position: relative; }
.bar, .choose, .bubble {
  position: absolute; padding: 4px; border-radius: 14px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.bar { left: max(8px, 50% - 632px); bottom: calc(12px + env(safe-area-inset-bottom) + var(--keys, 0px)); }
.bar, .part { display: flex; }
.part:not(:empty) + .part { margin-left: 5px; padding-left: 5px; border-left: 1px solid var(--edge); }
.part:empty { display: none; }
button {
  all: unset; box-sizing: border-box; display: flex; flex: none; align-items: center; gap: 7px; height: 36px;
  padding: 0 10px; border-radius: 10px; cursor: pointer; white-space: nowrap;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
button span { overflow: hidden; text-overflow: ellipsis; }
button.name { width: 164px; }
button.name span { font-weight: 600; }
button small {
  display: flex; flex-flow: row-reverse wrap; justify-content: flex-end; gap: 0 3px; height: 13px;
  overflow: hidden; color: var(--soft); font-size: 11px; line-height: 13px;
}
button.name small span { flex: none; max-width: 100%; font-weight: 400; }
button[aria-disabled="true"] { color: color-mix(in srgb, var(--ink) 35%, transparent); cursor: default; }
button[aria-pressed="true"] { background: color-mix(in srgb, var(--hand) 22%, transparent); color: var(--hand); }
button:focus-visible { outline: 2px solid var(--hand); outline-offset: -2px; }
svg {
  flex: none; width: 20px; height: 20px; fill: none; stroke: currentcolor; stroke-width: 1.7;
  stroke-linecap: round; stroke-linejoin: round;
}
.choose {
  box-sizing: border-box; bottom: calc(100% + 8px); overflow-y: auto; overscroll-behavior: contain;
  max-height: calc(
    100cqh - 100% - 28px - env(safe-area-inset-bottom) - max(var(--cover), env(safe-area-inset-top)) -
      var(--keys, 0px)
  );
  display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
}
.choose button {
  flex-direction: column; justify-content: center; gap: 4px; width: auto; height: 56px; padding: 0 2px;
  font-size: 12px; line-height: 16px;
}
.choose button span { display: block; max-width: 100%; white-space: normal; text-align: center; }
.choose input {
  all: unset; position: sticky; top: -4px; z-index: 1; box-sizing: border-box; width: 100%; height: 44px;
  padding: 0 10px; background: var(--raised); color: var(--ink); font-size: 16px; caret-color: var(--hand);
  user-select: text; -webkit-user-select: text;
}
.choose input::placeholder { color: var(--soft); opacity: 0.8; }
.choose > :not(button), .list > :only-child { grid-column: 1 / -1; }
.list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.list button { flex-direction: row; justify-content: start; height: 34px; padding: 0 10px; font-size: 14px; }
.list button span { overflow: hidden; text-align: start; text-overflow: ellipsis; white-space: nowrap; }
.list svg { display: none; }
.list:has(input:focus) > button:first-of-type { background: color-mix(in srgb, var(--hand) 14%, transparent); }
.list [role="heading"] {
  padding: 10px 10px 3px; overflow: hidden; color: var(--soft); font-size: 12px; font-weight: 600;
  line-height: 16px; text-overflow: ellipsis; white-space: nowrap;
}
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
.others, .bubbles { position: absolute; inset: 0; pointer-events: none; }
.pointer, .tag, .bubbles > div, .line, .remarks, .bubble { position: absolute; left: 0; top: 0; }
.pointer, .pill { display: flex; }
.pointer { transition: opacity 0.2s, display 0.2s allow-discrete; }
.pointer[hidden] { opacity: 0; }
.pointer > svg { width: 16px; height: 18px; fill: var(--own); stroke: var(--raised); stroke-width: 1.4; }
.pill {
  align-items: center; gap: 4px; max-width: 160px; box-sizing: border-box; padding: 0 7px; border-radius: 9px;
  background: var(--own); color: var(--raised); font-size: 12px; font-weight: 600; line-height: 18px;
}
.pill span, .head b, .bubble .at { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pill svg { width: 10px; height: 10px; fill: currentcolor; stroke: none; }
.pointer .pill { margin: 13px 0 0 -4px; }
.tag { transform: translate(-100%, calc(-100% - 5px)); }
.bubbles { --own: var(--hand); overflow: clip; isolation: isolate; }
.news { width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.line { width: 1px; height: 1.5px; transform-origin: 0 50%; background: var(--own); }
.bubble {
  z-index: 1; box-sizing: border-box; width: max-content; min-width: 112px; max-width: 264px; padding: 7px 14px 12px;
  pointer-events: auto; touch-action: none;
}
.bubble.asks { --hand: var(--raised); background: var(--own); color: var(--raised); }
.said {
  max-height: 212px; margin-right: -14px; padding-right: 14px; overflow: hidden auto; overscroll-behavior: contain;
  touch-action: pan-y;
}
.head { display: flex; align-items: center; min-height: 22px; font-size: 12px; }
.bubble p {
  margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text;
}
.bubble button { width: auto; height: auto; padding: 0; border-radius: 5px; }
.head b { margin-right: 6px; }
.bubble .at { display: block; text-decoration: underline; text-underline-offset: 2px; }
.bubble .away { flex: none; margin: 0 -5px 0 auto; padding: 5px; }
.bubble .away svg { width: 12px; height: 12px; }
.bubble .slot, textarea.words { padding: 7px 10px; border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
.bubble .slot, .bubble .slot:hover {
  --hand: var(--own); display: block; width: 100%; min-width: 236px; min-height: 36px; margin-top: 8px;
  font-size: 16px; line-height: 22px; background: var(--raised); color: var(--soft);
  box-shadow: 0 0 0 1px var(--edge); cursor: text;
}
.head > :empty, .head b:empty ~ .away, .slot:empty, .looks .away { display: none; }
.remarks {
  width: 14px; height: 14px; margin: 0 0 0 -14px; padding: 0; border-radius: 0; transform-origin: 100% 0;
  pointer-events: auto;
}
.remarks::before { content: ""; position: absolute; inset: -4px; }
.remarks::after { content: ""; flex: 1; align-self: stretch; clip-path: polygon(0 0, 100% 100%, 0 100%); background: var(--edge); }
.remarks:hover:not([aria-disabled="true"]) { background: none; }
.remarks:hover::after, .remarks[aria-expanded="true"]::after { background: var(--hand); }
.people {
  position: absolute; right: calc(8px + env(safe-area-inset-right)); display: flex; align-items: center;
  top: calc(6px + max(var(--cover), env(safe-area-inset-top)));
}
.people button { width: 36px; height: 36px; padding: 0; justify-content: center; border-radius: 50%; }
.people button[aria-pressed], .people button:hover { background: none; }
.people b, .more { font-size: 13px; font-weight: 650; line-height: 28px; }
.people b {
  display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%;
  background: var(--own); color: inherit; box-shadow: 0 0 0 1.5px var(--raised), 0 2px 7px #00000030;
}
.people svg { width: 13px; height: 13px; fill: currentcolor; stroke: none; }
.people [aria-pressed="true"] b { box-shadow: 0 0 0 2.5px var(--raised), 0 0 0 5px var(--own); }
.people .away b { opacity: 0.45; }
.more { padding: 0 6px; color: var(--soft); }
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
  .remarks::before { inset: -12px; }
  button, .list button { height: 46px; }
  .people button { width: 44px; height: 44px; }
}
@container (max-width: 900px) {
  .people:not(:empty) ~ .say { top: calc(52px + max(var(--cover), env(safe-area-inset-top))); }
  .bar { left: max(8px, 50% - 240px); bottom: calc(8px + env(safe-area-inset-bottom) + var(--keys, 0px)); }
  button { height: 46px; width: 44px; padding: 0; justify-content: center; }
  button span { display: none; }
  button.name { width: 92px; padding: 0 6px; }
  button.name span { display: block; }
  button.name svg { display: none; }
}
@container (max-width: ${NARROW - 1}px) {
  .bubble { width: calc(100cqw - 16px); max-width: none; padding-top: 4px; }
  .bubble .at { padding: 12px 0; }
  .bubble .away { margin-right: -14px; padding: 16px; }
  .bubble .slot, textarea.words { min-height: 44px; padding: 11px 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .say, .pointer { transition: none; }
  .ring:not(.done) { visibility: hidden; }
}
`;
