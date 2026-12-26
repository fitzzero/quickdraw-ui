// How the parts of a board look that are HTML: the bar, the field and a few words. They stand in a shadow root,
// so no style sheet of an app gets in, and none of these gets out.
export const STYLE = `
:host { display: block; }
.board {
  position: relative; width: 100%; height: 100%; overflow: hidden; outline: 0;
  font: 14px/20px system-ui, sans-serif; color: var(--ink); background: var(--ground);
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent; overscroll-behavior: none;
}
canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
.gauge { position: absolute; width: 0; height: 0; overflow: hidden; visibility: hidden; }
.gauge div { position: relative; }
.bar {
  position: absolute; left: 50%; bottom: calc(12px + env(safe-area-inset-bottom)); transform: translateX(-50%);
  display: flex; max-width: calc(100% - 16px); padding: 4px; border-radius: 14px;
  background: var(--raised); box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.bar div { display: flex; min-width: 0; }
.bar div + div { margin-left: 5px; padding-left: 5px; border-left: 1px solid var(--edge); }
button {
  all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 7px; height: 36px;
  padding: 0 10px; border-radius: 10px; cursor: pointer; white-space: nowrap; min-width: 0;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
button span { overflow: hidden; text-overflow: ellipsis; max-width: 180px; }
button.name span { font-weight: 600; }
button:disabled { opacity: 0.35; cursor: default; }
button[aria-pressed="true"] { background: color-mix(in srgb, var(--hand) 22%, transparent); color: var(--hand); }
button:focus-visible { outline: 2px solid var(--hand); outline-offset: -2px; }
svg {
  flex: none; width: 20px; height: 20px; fill: none; stroke: currentcolor; stroke-width: 1.7;
  stroke-linecap: round; stroke-linejoin: round;
}
@media (hover: hover) { button:hover:not(:disabled) { background: color-mix(in srgb, var(--hand) 14%, transparent); } }
textarea {
  position: absolute; left: 0; top: 0; box-sizing: border-box; margin: 0; padding: 0 6px; border: 0;
  outline: 2px solid var(--hand); border-radius: 6px; background: var(--raised); color: var(--ink);
  font-family: inherit; resize: none; overflow: hidden; white-space: nowrap;
  user-select: text; -webkit-user-select: text; caret-color: var(--hand);
}
textarea::placeholder { color: var(--soft); opacity: 0.8; }
[hidden] { display: none; }
.hint {
  position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); width: max-content;
  max-width: 86%; text-align: center; font-size: 17px; line-height: 27px; color: var(--soft); pointer-events: none;
}
.say {
  position: absolute; left: 50%; top: calc(12px + env(safe-area-inset-top)); transform: translateX(-50%);
  width: max-content; max-width: min(520px, 86%); padding: 7px 13px; border-radius: 10px; text-align: center;
  background: var(--ink); color: var(--raised); pointer-events: none; opacity: 0; transition: opacity 0.18s;
}
.say.on { opacity: 1; }
@media (max-width: 640px) {
  .bar { bottom: calc(8px + env(safe-area-inset-bottom)); }
  button { height: 46px; min-width: 44px; padding: 0 11px; justify-content: center; }
  button span { display: none; }
  button.name { padding: 0 8px; }
  button.name span { display: block; max-width: 84px; }
  button.name svg { display: none; }
}
@media (prefers-reduced-motion: reduce) { .say { transition: none; } }
`;
