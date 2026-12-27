// How the threads look: the panel, its button at the corner, and the pins on the board.
import { NARROW } from "#web/board/style";

const CORNER = "max(var(--cover), env(safe-area-inset-top))";
/** Between two parts of the panel. */
const LINE = "1px solid color-mix(in srgb, var(--edge) 45%, transparent)";
export const THREAD_STYLE = `
.threads [hidden], .threads[hidden], .talks [hidden], .asked[hidden] { display: none; }
.threads button, .talks, .asked button { width: auto; height: auto; padding: 0; justify-content: flex-start; }
.threads button span { display: block; overflow: hidden; text-overflow: ellipsis; }
.talks {
  position: absolute; right: calc(8px + env(safe-area-inset-right)); top: calc(6px + ${CORNER});
  width: 36px; height: 36px; justify-content: center; border-radius: 50%; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 2px 7px #00000026;
}
.talks:hover:not([aria-disabled="true"]) { background: color-mix(in srgb, var(--hand) 14%, var(--raised)); }
.talks[aria-expanded="true"] { color: var(--hand); }
.talks ~ .people { right: calc(50px + env(safe-area-inset-right)); }
.talks i, .threads i {
  box-sizing: border-box; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; text-align: center;
  background: var(--hand); color: var(--raised); font-size: 11px; font-style: normal; font-weight: 700; line-height: 18px;
}
.talks i { position: absolute; right: -4px; top: -4px; }
.talks i:empty, .threads i:empty { display: none; }
.asked { position: absolute; right: calc(8px + env(safe-area-inset-right)); top: calc(50px + ${CORNER}); }
.asked button {
  max-width: min(340px, 100cqw - 16px); padding: 9px 14px; border-radius: 12px;
  box-shadow: 0 6px 22px #0000002e; animation: come 0.16s ease-out;
}
.asked button span {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  white-space: normal; overflow-wrap: anywhere;
}
.asked button, .asked button:hover:not([aria-disabled="true"]) { background: var(--hand); color: var(--raised); }
@keyframes come { from { opacity: 0; translate: 0 6px; } }

.threads {
  outline: 0; position: absolute; right: calc(8px + env(safe-area-inset-right)); top: calc(50px + ${CORNER});
  bottom: calc(76px + env(safe-area-inset-bottom)); box-sizing: border-box; width: 340px; overflow: hidden;
  display: flex; flex-direction: column; border-radius: 14px; background: var(--raised);
  box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e; animation: come 0.16s ease-out;
}
.tops { display: flex; align-items: center; gap: 2px; padding: 6px; border-bottom: ${LINE}; }
.tops h2 { flex: 1; margin: 0; padding: 6px 8px; font: inherit; font-weight: 650; }
.title {
  flex: 1; min-width: 0; box-sizing: border-box; padding: 6px 8px; border: 0; border-radius: 8px; outline: 0;
  background: none; color: inherit; font: inherit; font-weight: 650; text-overflow: ellipsis;
}
.title:not(:read-only):hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
.title:focus { outline: 2px solid var(--hand); outline-offset: -2px; }
.tops button { min-width: 32px; height: 32px; justify-content: center; border-radius: 9px; }
.tops .back { padding: 0 6px 0 4px; gap: 2px; }

.rows { flex: 1; min-height: 0; padding: 4px; overflow: hidden auto; overscroll-behavior: contain; }
.threads .row {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1px 10px; align-items: center; width: 100%;
  padding: 8px 10px;
}
.row b { overflow: hidden; text-overflow: ellipsis; font-weight: 550; }
.row.fresh b { font-weight: 750; }
.row.done b { font-weight: 450; }
.row time, .row span, .fold, .none, .who time, .doing { color: var(--soft); font-size: 12px; }
.row time, .row i { justify-self: end; }
.threads .fold { width: 100%; padding: 9px 10px; }
.fold::before { content: ""; width: 5px; height: 5px; margin: 0 3px; border: solid; border-width: 0 1.5px 1.5px 0; rotate: -45deg; }
.fold[aria-expanded="true"]::before { rotate: 45deg; }
.none { margin: 10px; }

.talked { position: relative; flex: 1; min-height: 0; display: flex; }
.log {
  flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 6px 14px; outline: 0;
  overflow: hidden auto; overscroll-behavior: contain; user-select: text; -webkit-user-select: text;
}
.log:focus-visible { box-shadow: inset 0 0 0 2px var(--hand); }
.log > :first-child { margin-top: auto; }
.word { flex: none; margin: 0 -8px; padding: 2px 8px; border-radius: 8px; }
.word.first { padding-top: 8px; }
.word p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.word a { color: var(--hand); }
.word.asks p { padding-left: 9px; border-left: 2.5px solid var(--hand); }
.word.goes { animation: pale 0.2s 0.4s both; }
@keyframes pale { to { opacity: 0.55; } }
.word.lost > :not(.again) { opacity: 0.55; }
.word.found { animation: found 1.8s; }
@keyframes found { 0%, 50% { background: color-mix(in srgb, var(--hand) 24%, transparent); } }
.who { --own: var(--ink); display: flex; align-items: center; gap: 4px; line-height: 18px; }
.who b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--own); font-size: 12px; font-weight: 700; }
.who svg { width: 11px; height: 11px; fill: var(--own); stroke: none; }
.who time { flex: none; margin-left: 3px; }
.threads .again { gap: 4px; padding: 3px 8px 3px 4px; margin: 2px 0 2px -4px; color: var(--hand); font-weight: 600; }
.again svg { width: 17px; height: 17px; }
.threads .below {
  position: absolute; left: 50%; bottom: 6px; translate: -50% 0; padding: 4px 12px; border-radius: 14px;
  box-shadow: 0 2px 9px #00000030; font-size: 12px; font-weight: 600;
}
.threads .below, .threads .below:hover:not([aria-disabled="true"]) { background: var(--hand); color: var(--raised); }
.doing { flex: none; height: 20px; margin: 0; padding: 0 14px 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.doing:not(:empty)::before {
  content: ""; display: inline-block; width: 7px; height: 7px; margin-right: 7px; border-radius: 50%;
  background: var(--hand); animation: pulse 0.7s ease-in-out infinite alternate;
}
@keyframes pulse { from { opacity: 0.25; } }

.write { flex: none; padding: 8px; border-top: ${LINE}; }
.signs { display: flex; flex-wrap: wrap; gap: 4px; margin: 3px 0 4px; }
.write .signs { margin: 0 0 6px; }
.signs:empty { display: none; }
.threads .sign {
  display: inline-flex; align-items: center; gap: 5px; box-sizing: border-box; max-width: 100%; height: 24px;
  padding: 0 9px; border-radius: 12px; font-size: 12px; background: color-mix(in srgb, var(--ink) 9%, transparent);
}
.threads .write .sign { padding-right: 5px; background: color-mix(in srgb, var(--hand) 18%, transparent); }
.sign svg { width: 14px; height: 14px; }
.sign b {
  min-width: 16px; height: 16px; margin-left: -5px; border-radius: 8px; text-align: center; font-size: 11px;
  line-height: 16px; background: var(--ink); color: var(--raised);
}
.typed { position: relative; display: flex; }
.threads textarea {
  position: static; flex: 1; min-width: 0; min-height: 40px; max-height: 130px; padding: 10px 42px 10px 12px;
  border-radius: 12px; outline: 1px solid var(--edge); outline-offset: -1px; background: none; font-size: inherit;
  line-height: 20px; white-space: pre-wrap; overflow-wrap: anywhere; overflow-y: auto; overscroll-behavior: contain;
}
.threads textarea:focus { outline: 2px solid var(--hand); }
.threads .send {
  position: absolute; right: 5px; bottom: 5px; width: 30px; height: 30px; justify-content: center; border-radius: 9px;
}
.threads .send, .threads .send:hover:not([aria-disabled="true"]) { background: var(--hand); color: var(--raised); }

.pin, .threads .pin {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 20px; height: 20px;
  margin: -1px 1px; padding: 0 4px; border-radius: 10px; vertical-align: middle; font-size: 12px; font-weight: 700; line-height: 1;
}
.pin, .pin:hover:not([aria-disabled="true"]) { background: var(--ink); color: var(--raised); }
.threads .pin[aria-disabled="true"], .threads .sign[aria-disabled="true"] {
  background: none; color: var(--soft); box-shadow: inset 0 0 0 1px var(--edge); text-decoration: line-through; cursor: default;
}
.sign[aria-disabled="true"] b { background: none; color: inherit; }
.pins { position: absolute; inset: 0; overflow: clip; pointer-events: none; isolation: isolate; }
.pins .pin {
  position: absolute; left: -11px; top: -11px; width: auto; min-width: 22px; height: 22px; margin: 0; pointer-events: auto;
  border-radius: 11px; box-shadow: 0 0 0 2px var(--raised), 0 2px 7px #00000050;
}
.pins .pin::after { content: ""; position: absolute; inset: -8px; }
.pins .next, .pins .next:hover:not([aria-disabled="true"]) { background: var(--hand); }
.pins .next:empty::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentcolor; }
@media (hover: hover) {
  .typed:has(textarea:placeholder-shown:not(:focus))::after {
    content: "/"; position: absolute; right: 11px; top: 10px; width: 20px; border-radius: 5px; text-align: center;
    font-size: 12px; color: var(--soft); box-shadow: inset 0 0 0 1px var(--edge); pointer-events: none;
  }
}
@media (pointer: coarse) {
  .talks { width: 44px; height: 44px; }
  .talks ~ .people { right: calc(56px + env(safe-area-inset-right)); }
  .threads, .asked { top: calc(56px + ${CORNER}); }
  .title, .threads textarea { font-size: 16px; }
  .tops button { min-width: 44px; height: 40px; }
  .threads .sign { height: 32px; border-radius: 16px; }
  .threads .write .sign { padding-right: 8px; }
}
@container (max-width: 900px) {
  .talks ~ .say { top: calc(52px + ${CORNER}); }
}
@container (max-width: ${NARROW - 1}px) {
  .threads {
    left: 0; right: 0; top: auto; bottom: var(--low, 0); width: auto; height: var(--high, 50%);
    padding-bottom: var(--rim, 0); border-radius: 16px 16px 0 0;
  }
  .title, .threads textarea { font-size: 16px; }
  .asked { left: 8px; }
  .asked button { max-width: none; width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .threads, .asked button, .doing:not(:empty)::before { animation: none; }
}
`;
