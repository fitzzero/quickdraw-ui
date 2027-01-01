// How a walk through the drawing looks: the words at the lower edge with a few buttons, and no bars.
import { NARROW, WIDE } from "#web/board/style";

const LOW = "env(safe-area-inset-bottom)";
/** In a window that is less high than this, the buttons stand beside the words and not below them. */
const FLAT = 480;
/** What the die covers at the right of a desk, with room beside it. As much stays free at the left. */
const DIE = 138;
/** So wide is the place of the last button at least. A thumb that goes on quickly doesn't end the walk by mistake. */
const APART = 64;
export const WALK_STYLE = `
.walks > .bar, .walks > .tip, .walks > .corner, .walks > .asked, .walks > .bubbles, .walks > .pins { display: none; }
.walks > .threads { visibility: hidden; }
.walk[hidden] { display: none; }
.walk {
  position: absolute; left: 50%; bottom: calc(14px + ${LOW}); transform: translateX(-50%); box-sizing: border-box;
  width: min(720px, 100% - ${DIE * 2}px); padding: 12px 10px 8px; border-radius: 14px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
}
.told { display: grid; font-size: 19px; line-height: 27px; }
.told > div {
  grid-area: 1 / 1; min-width: 0; max-height: 38cqh; padding: 0 14px; overflow: hidden auto; overscroll-behavior: contain;
  text-align: center; text-wrap: balance; white-space: pre-line; overflow-wrap: anywhere;
}
.now { display: grid; align-content: safe center; touch-action: pan-y; user-select: text; -webkit-user-select: text; }
.every { display: grid; visibility: hidden; pointer-events: none; }
.every > div { grid-area: 1 / 1; }
.turns {
  display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 128px) auto minmax(${APART}px, 1fr);
  align-items: center; gap: 2px; margin-top: 6px; color: var(--soft);
}
.turns .back { grid-column: 2; }
.turns .back svg { transform: scaleX(-1); }
.turns .next { color: var(--ink); }
.turns .count { width: 100%; padding: 0; justify-content: center; font-variant-numeric: tabular-nums; }
.turns .leave { justify-self: end; }
.turns [aria-disabled="true"] { color: inherit; opacity: 0.35; }
.turns .count[aria-disabled="true"] { opacity: 1; }
.turns .count[aria-disabled="false"] { color: var(--hand); box-shadow: inset 0 0 0 1.5px var(--hand); }
.heard { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@container (max-width: ${WIDE - 1}px) {
  .walks > .die { display: none; }
  .walk { width: min(720px, 100% - 16px); bottom: calc(8px + ${LOW}); }
}
@container (max-width: ${NARROW - 1}px) {
  .walk { padding: 10px 6px 4px; }
  .told { font-size: 17px; line-height: 24px; }
  .told > div { padding: 0 10px; }
  .turns { margin-top: 4px; }
}
@container (max-height: ${FLAT - 1}px) {
  .walk { display: flex; align-items: center; gap: 6px; padding: 6px 6px 6px 8px; }
  .told { flex: 1; font-size: 16px; line-height: 22px; }
  .told > div { text-align: start; }
  .turns { grid-template-columns: auto 128px auto ${APART}px; margin: 0; }
  .turns .back { grid-column: auto; }
}
`;
