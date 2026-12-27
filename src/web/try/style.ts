// How it looks around a page that somebody tries. The page itself stands in the same shadow root, and has to look as it does
// in an app. So each rule here is for one of these parts: a bare `button`, or a font on the root, would reach the page as well.
// `browser/try-same.spec.ts` compares the two.
export const STYLE = `
:host {
  position: relative; display: block; width: 100%; height: 100%; overflow: hidden; overscroll-behavior: none;
}
.ground { position: absolute; inset: 0; background: var(--ground); }
.ground.whole { background: var(--paper); }
.room {
  position: absolute; top: max(var(--cover), env(safe-area-inset-top)); right: env(safe-area-inset-right);
  bottom: env(safe-area-inset-bottom); left: env(safe-area-inset-left);
}
.frame {
  position: absolute; transform-origin: 0 0; border-radius: 8px;
  box-shadow: 0 0 0 1px var(--edge), 0 8px 34px var(--shadow);
}
.frame.whole { border-radius: 0; box-shadow: none; }
.frame > .qd { transform-origin: 0 0; border-radius: inherit; outline: 0; }
.edge, .looks, .said {
  color: var(--ink); font: 14px/20px system-ui, sans-serif;
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
}
.edge {
  position: absolute; right: env(safe-area-inset-right); top: calc(50% + var(--by, 0px)); transform: translateY(-50%);
  display: grid; border-radius: 12px 0 0 12px; background: var(--raised); touch-action: none;
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e; animation: come 0.25s;
}
@keyframes come { from { opacity: 0; } }
.press {
  all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; cursor: pointer;
  user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
}
.press:focus-visible { outline: 2px solid var(--hand); outline-offset: -2px; }
.press[aria-pressed="true"], .press[aria-expanded="true"] {
  background: color-mix(in srgb, var(--hand) 22%, transparent); color: var(--hand);
}
@media (hover: hover) {
  .press:hover { background: color-mix(in srgb, var(--hand) 14%, transparent); }
}
.edge .press { width: 34px; height: 40px; border-radius: 10px 0 0 10px; }
.press svg {
  width: 20px; height: 20px; fill: none; stroke: currentcolor; stroke-width: 1.7; stroke-linecap: round;
  stroke-linejoin: round;
}
.looks {
  position: absolute; right: calc(44px + env(safe-area-inset-right)); top: 50%; transform: translateY(-50%);
  box-sizing: border-box; width: max-content; max-width: min(260px, calc(100% - 60px)); max-height: calc(100% - 32px);
  overflow: hidden auto; overscroll-behavior: contain; padding: 11px 12px 12px; border-radius: 14px;
  background: var(--raised); box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.looks > div { display: flex; flex-wrap: wrap; gap: 6px; }
.looks b, .looks p { flex: 1 0 100%; margin: 0; color: var(--soft); font-size: 12px; font-weight: 400; line-height: 16px; }
.looks > * + * { margin-top: 14px; }
.looks .press { height: 32px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--soft); }
.looks .press[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--hand); }
.said {
  position: absolute; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom)); transform: translateX(-50%);
  box-sizing: border-box; width: max-content; max-width: min(520px, 86%); margin: 0; padding: 7px 13px;
  border-radius: 10px; background: var(--ink); color: var(--raised); text-align: center; white-space: pre-line;
  pointer-events: none; visibility: hidden; opacity: 0; transition: opacity 0.18s, visibility 0.18s;
}
.said.on { visibility: visible; opacity: 1; }
.edge[hidden], .looks[hidden], .press[hidden] { display: none; }
@media (pointer: coarse) {
  .edge .press { width: 38px; height: 46px; }
  .looks { right: calc(48px + env(safe-area-inset-right)); }
  .looks .press { height: 44px; padding: 0 13px; }
}
@media (prefers-reduced-motion: reduce) {
  .said { transition: none; }
  .edge { animation: none; }
}
@media print {
  :host { display: none; }
}
`;
