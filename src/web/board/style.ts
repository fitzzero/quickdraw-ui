// How the parts of a board look that are HTML: the bar, the field and a few words. They stand in a shadow root,
// so no style sheet of an app gets in, and none of these gets out.

/** So far the bar stays away from the edges of the window, and its buttons from its own, as the style says. */
export const EDGE = 8;
export const PAD = 4;
/** And so far each part of it from the next one, along with the line between them. */
export const APART = 11;
/** In a window that is less wide, bubbles stand right above the bar. */
export const NARROW = 640;
/** And in one that is less wide than this, the tools stand near the thumb and not at the top. */
export const WIDE = 900;
const TOP = "max(var(--cover), env(safe-area-inset-top))";
const LOW = "env(safe-area-inset-bottom) + var(--keys, 0px)";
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
.board.hidden { visibility: hidden; }
.over { position: absolute; inset: 0; }
.paper { display: none; }
@media print {
  .board, .board.hidden { background: #fff; visibility: visible; }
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
.bar { width: max-content; }
.bar[hidden] { display: none; }
.bar, .part { display: flex; }
.part:not(:empty) + .part { margin-left: 5px; padding-left: 5px; border-left: 1px solid color-mix(in srgb, var(--edge) 45%, transparent); }
.tools { --off: calc(14px + ${TOP}); left: 0; right: 0; top: var(--off); margin: 0 auto; }
.tools .slim { position: relative; width: 38px; height: 38px; }
.bar:has(> .choose:not([hidden])) { z-index: 1; }
.tools > .choose { top: calc(100% + 8px); bottom: auto; }
.foot { --off: calc(14px + ${LOW}); left: calc(14px + env(safe-area-inset-left)); bottom: var(--off); }
.about { left: 0; top: 0; }
.about.away { visibility: hidden; }
.about.down > .choose { top: calc(100% + 8px); bottom: auto; }
kbd {
  position: absolute; right: 4px; bottom: 1px; font: 500 9px/12px ui-monospace, monospace; color: var(--soft);
}
/* That sign is smaller than a letter. */
.name kbd { right: 7px; bottom: 3px; font-size: 13px; }
kbd:empty { display: none; }
kbd svg { width: 10px; height: 10px; stroke-width: 2.4; }
.choose kbd { display: none; }
.tools [aria-pressed="true"] kbd { color: inherit; }
.tip {
  position: absolute; left: 50%; top: calc(68px + ${TOP}); transform: translateX(-50%); display: flex; gap: 14px;
  width: max-content; max-width: calc(100% - 32px); color: var(--soft); font-size: 12px; pointer-events: none;
}
.tip:empty { display: none; }
.tip kbd, .all-keys kbd {
  position: static; margin-right: 6px; padding: 1px 5px; border-radius: 5px; color: var(--ink); font-size: 11px; line-height: 16px;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--edge) 60%, transparent);
}
.corner {
  position: absolute; top: calc(14px + ${TOP}); display: flex; align-items: center; gap: 2px; min-height: 46px;
  box-sizing: border-box; padding: 4px; border-radius: 14px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.corner:empty { display: none; }
.corner:has([aria-expanded="true"]) { z-index: 2; }
.start { left: calc(14px + env(safe-area-inset-left)); max-width: calc(50% - 265px); }
.corner.start * { flex-shrink: 1; min-width: 0; }
.end { right: calc(14px + env(safe-area-inset-right)); }
.all-keys {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); box-sizing: border-box; outline: 0;
  max-width: calc(100% - 32px); max-height: calc(100% - 32px); overflow: auto; padding: 18px 22px 20px;
  display: grid; grid-template-columns: auto auto; gap: 8px 40px; border-radius: 16px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 12px 40px #0000004d;
}
.all-keys h2 { margin: 0 0 8px; font: inherit; font-weight: 650; }
.all-keys dl { display: grid; grid-template-columns: max-content auto; gap: 6px 14px; margin: 0; align-items: baseline; }
.all-keys dt { text-align: right; }
.all-keys dt kbd { margin: 0 0 0 4px; }
.all-keys dd { margin: 0; color: var(--soft); }
.part:empty { display: none; }
button, .corner a {
  all: unset; box-sizing: border-box; display: flex; flex: none; align-items: center; gap: 7px; height: 36px;
  padding: 0 10px; border-radius: 10px; cursor: pointer; white-space: nowrap;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
button span, .corner a span { overflow: hidden; text-overflow: ellipsis; }
button.name { position: relative; width: 164px; padding-right: 18px; }
button.slim { width: 36px; padding: 0; justify-content: center; }
button.slim span, button.bare svg { display: none; }
button.bare { min-width: 52px; justify-content: center; padding: 0 4px; font-variant-numeric: tabular-nums; }
button.name span { font-weight: 600; }
button small {
  display: flex; flex-flow: row-reverse wrap; justify-content: flex-end; gap: 0 3px; height: 13px;
  overflow: hidden; color: var(--soft); font-size: 11px; line-height: 13px;
}
button.name small span { flex: none; max-width: 100%; font-weight: 400; }
button[aria-disabled="true"] { color: color-mix(in srgb, var(--ink) 35%, transparent); cursor: default; }
button[aria-pressed="true"] { background: color-mix(in srgb, var(--hand) 22%, transparent); color: var(--hand); }
button:focus-visible, .corner a:focus-visible { outline: 2px solid var(--hand); outline-offset: -2px; }
svg {
  flex: none; width: 20px; height: 20px; fill: none; stroke: currentcolor; stroke-width: 1.7;
  stroke-linecap: round; stroke-linejoin: round;
}
.choose {
  box-sizing: border-box; bottom: calc(100% + 8px); overflow-y: auto; overscroll-behavior: contain;
  max-height: calc(100cqh - 100% - var(--off) - 24px - ${TOP});
  display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
}
.choose button {
  flex-direction: column; justify-content: start; gap: 4px; width: auto; height: auto; min-height: 56px; padding: 8px 2px 4px;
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
.inks { display: flex; align-items: center; justify-content: space-between; padding-left: 12px; color: var(--soft); font-size: 12px; }
.dots { display: flex; }
.choose .dots button { justify-content: center; width: 36px; height: 36px; min-height: 0; padding: 0; }
.choose .dots span { display: none; }
.dots button::before { content: ""; width: 14px; height: 14px; border-radius: 50%; background: var(--own); }
.dots button[aria-pressed="true"] { background: none; }
.dots button[aria-pressed="true"]::before { box-shadow: 0 0 0 2px var(--raised), 0 0 0 4px var(--own); }
.list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.list button { flex-direction: row; height: 34px; min-height: 0; padding: 0 10px; font-size: 14px; }
.list button span { overflow: hidden; text-align: start; text-overflow: ellipsis; white-space: nowrap; }
.list svg { display: none; }
.list:has(input:focus) > button:first-of-type { background: color-mix(in srgb, var(--hand) 14%, transparent); }
.list [role="heading"] {
  padding: 10px 10px 3px; overflow: hidden; color: var(--soft); font-size: 12px; font-weight: 600;
  line-height: 16px; text-overflow: ellipsis; white-space: nowrap;
}
@media (hover: hover) {
  button:hover:not([aria-disabled="true"]), .corner a:hover { background: color-mix(in srgb, var(--hand) 14%, transparent); }
}
textarea {
  position: absolute; left: 0; top: 0; box-sizing: border-box; margin: 0; padding: 0 6px; border: 0;
  outline: 2px solid var(--hand); border-radius: 6px; background: var(--raised); color: var(--ink);
  font-family: inherit; resize: none; overflow: hidden; white-space: nowrap;
  user-select: text; -webkit-user-select: text; caret-color: var(--hand);
}
textarea.wrap, textarea.sentence { white-space: pre-wrap; overflow-wrap: anywhere; }
textarea.sentence { font-weight: 600; }
textarea::placeholder { color: var(--soft); opacity: 0.8; }
.others, .bubbles { position: absolute; inset: 0; pointer-events: none; }
.bubbles.aside { visibility: hidden; }
.die {
  position: absolute; right: calc(14px + var(--right, 0px) + env(safe-area-inset-right)); bottom: calc(14px + ${LOW});
  display: grid; gap: 6px; justify-items: center; padding: 8px; border-radius: 14px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.die canvas { position: static; width: 96px; height: 92px; cursor: grab; }
.both { display: flex; justify-self: stretch; padding: 2px; border-radius: 10px; background: var(--ground); }
.both button { flex: 1; justify-content: center; height: 26px; padding: 0 6px; border-radius: 8px; color: var(--soft); }
.both button[aria-pressed="true"] { background: var(--ink); color: var(--raised); }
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
.remarks::after { content: ""; flex: 1; align-self: stretch; clip-path: polygon(0 0, 100% 100%, 0 100%); background: var(--soft); }
.remarks:hover:not([aria-disabled="true"]) { background: none; }
.remarks:hover::after, .remarks[aria-expanded="true"]::after { background: var(--hand); }
.people { position: relative; display: flex; align-items: center; }
.people > button:not(.more) { width: 36px; height: 36px; padding: 0; justify-content: center; border-radius: 50%; }
.people > button:not(.more)[aria-pressed], .people > button:not(.more):hover { background: none; }
.people b, .more { font-size: 13px; font-weight: 650; line-height: 28px; }
.people b {
  display: flex; flex: none; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%;
  background: var(--own); color: inherit; box-shadow: 0 0 0 1.5px var(--raised), 0 2px 7px #00000030;
}
.people svg { width: 13px; height: 13px; fill: currentcolor; stroke: none; }
.people [aria-pressed="true"] b { box-shadow: 0 0 0 2.5px var(--raised), 0 0 0 5px var(--own); }
.people .away b { opacity: 0.45; }
.more { min-width: 32px; justify-content: center; padding: 0 7px; color: var(--soft); font-variant-numeric: tabular-nums; }
.more[aria-expanded="true"] { background: color-mix(in srgb, var(--hand) 22%, transparent); color: var(--hand); }
.roster {
  top: calc(100% + 8px); right: 0; bottom: auto; display: flex; flex-direction: column;
  min-width: 176px; max-width: min(240px, calc(100cqw - 16px));
}
.roster button { flex-direction: row; justify-content: start; gap: 9px; width: 100%; height: 36px; padding: 0 8px; font-size: 14px; }
.roster span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
[hidden] { display: none; }
.hint {
  position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); width: max-content;
  max-width: 86%; text-align: center; font-size: 17px; line-height: 27px; color: var(--soft); pointer-events: none;
}
.say {
  position: absolute; left: 50%; top: calc(94px + ${TOP});
  transform: translateX(-50%);
  width: max-content; max-width: min(520px, 86%); padding: 7px 13px; border-radius: 10px; text-align: center;
  background: var(--ink); color: var(--raised); pointer-events: none; opacity: 0; transition: opacity 0.18s;
}
.say.on { opacity: 1; }
.say.asks {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 12px; box-sizing: border-box;
  max-width: min(720px, 92%); padding: 6px 7px 6px 14px; pointer-events: auto;
}
.say:not(.on) { visibility: hidden; pointer-events: none; transition: opacity 0.18s, visibility 0.18s; }
.say button {
  width: auto; height: 32px; padding: 0 11px; border-radius: 7px;
  background: var(--raised); color: var(--ink); font-weight: 600; white-space: nowrap;
}
.say button:hover:not([aria-disabled="true"]) { background: color-mix(in srgb, var(--raised) 84%, var(--ink)); }
.say button:focus-visible { outline: 2px solid var(--raised); outline-offset: 2px; }
@media (pointer: coarse) {
  .choose .dots button { width: 44px; height: 44px; }
  .remarks::before { inset: -12px; }
  button, .list button, .roster button, .corner a { height: 44px; }
  .part .slim, .tools .slim, .people > button:not(.more) { width: 44px; height: 44px; }
}
@container (max-width: ${WIDE - 1}px) {
  .say { top: calc(68px + ${TOP}); }
  .corner { top: calc(8px + ${TOP}); }
  .start { left: calc(8px + env(safe-area-inset-left)); max-width: calc(100% - var(--end, 0px) - 24px); }
  .end { right: calc(8px + env(safe-area-inset-right)); }
  .tools { --off: calc(8px + ${LOW}); top: auto; bottom: var(--off); }
  .tools > .choose { top: auto; bottom: calc(100% + 8px); }
  .tools .slim { width: 44px; height: 44px; }
  .part kbd:not(:has(svg)) { display: none; }
  .foot, .about { --off: calc(68px + ${LOW}); left: calc(8px + env(safe-area-inset-left)); bottom: var(--off); }
  .tip {
    top: auto; bottom: calc(128px + ${LOW}); left: 8px; transform: none; box-sizing: border-box; max-width: calc(100% - 16px);
    padding: 5px 10px 5px 6px; border-radius: 9px; background: var(--raised); box-shadow: 0 0 0 1px var(--edge);
  }
  .tip span + span { display: none; }
  .about { top: auto; }
  .die { right: calc(8px + env(safe-area-inset-right)); bottom: calc(68px + ${LOW}); padding: 3px 4px; }
  .board:has(.about:not([hidden])) .die { bottom: calc(128px + ${LOW}); }
  .die canvas { width: 48px; height: 46px; }
  .both { display: none; }
  .choose .dots button { width: 44px; height: 44px; }
  button, .roster button, .corner a { height: 44px; }
  .part .slim { width: 44px; }
  button.name { width: 92px; padding: 0 3px 0 8px; }
  button.name svg { display: none; }
}
@container (max-width: ${NARROW - 1}px) {
  .bubble { width: calc(100cqw - 16px); max-width: none; padding-top: 4px; }
  .bubble .at { padding: 12px 0; }
  .bubble .away { margin-right: -14px; padding: 16px; }
  .bubble .slot, textarea.words { min-height: 44px; padding: 11px 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .say, .say:not(.on), .pointer { transition: none; }
}
`;
