// How the editor looks, and the lists that open beside something. They stand in the same shadow root as the rest.
import { NARROW } from "#web/board/style";

const TOP = "max(var(--cover), env(safe-area-inset-top))";
/** What one types in or chooses from is a bit darker than the panel, or lighter at night. */
const FIELD = "color-mix(in srgb, var(--ink) 7%, transparent)";
const LINE = "color-mix(in srgb, var(--edge) 45%, transparent)";
export const LAYER_STYLE = `
.layer {
  position: absolute; left: calc(14px + env(safe-area-inset-left)); top: calc(74px + ${TOP}); box-sizing: border-box;
  width: 276px; max-height: calc(100cqh - 148px - ${TOP} - env(safe-area-inset-bottom)); overflow: hidden auto;
  overscroll-behavior: contain; padding: 10px 12px 8px; display: flex; flex-direction: column; gap: 9px; outline: 0;
  border-radius: 14px; background: var(--raised); box-shadow: 0 0 0 1px var(--edge), 0 6px 22px #0000002e;
  font-size: 13px; line-height: 18px; scrollbar-width: thin;
}
.layer [hidden], .layer[hidden] { display: none; }
.layer > * { flex: none; }
.layer hr { all: unset; height: 1px; margin: 0 -12px; background: ${LINE}; }
.layer button { height: 32px; padding: 0 9px; border-radius: 8px; }
.layer svg { width: 18px; height: 18px; }
.layer .small { width: 28px; height: 28px; padding: 0; justify-content: center; color: var(--soft); }
.layer .small span, .layer .dot span { display: none; }
.layer input, .layer textarea {
  all: unset; box-sizing: border-box; flex: 1; min-width: 0; height: 32px; padding: 0 9px; border-radius: 8px;
  background: ${FIELD}; color: var(--ink); cursor: text; user-select: text; -webkit-user-select: text; caret-color: var(--hand);
}
.layer textarea { height: auto; min-height: 32px; max-height: 120px; padding: 7px 9px; field-sizing: content; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
.layer input:focus, .layer textarea:focus { outline: 2px solid var(--hand); outline-offset: -2px; }
.layer ::placeholder { color: var(--soft); opacity: 0.8; }
.layer ::-webkit-calendar-picker-indicator { display: none !important; }
.layer .top { display: flex; align-items: center; gap: 6px; }
.layer .top i { display: flex; }
.layer .top > :last-child { margin-left: auto; }
.layer .called, .layer .count { font-weight: 650; font-size: 14px; }
.layer .count { padding: 7px 9px; }
.layer .address { display: flex; align-items: center; gap: 2px; margin: -7px 0 -3px; padding-left: 2px; color: var(--soft); }
.layer .address code { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 11px/16px ui-monospace, monospace; }
.layer .address svg { width: 14px; height: 14px; }
.fact { display: grid; grid-template-columns: 62px minmax(0, 1fr); align-items: center; gap: 8px; }
.fact > span { color: var(--soft); }
.fact > datalist { display: none; }
.layer .pick { width: 100%; justify-content: flex-start; background: ${FIELD}; }
.layer .pick svg:last-child { width: 14px; margin-left: auto; opacity: 0.6; }
.seg { display: flex; padding: 2px; border-radius: 9px; background: ${FIELD}; }
.layer .seg button { flex: 1; height: 28px; justify-content: center; border-radius: 7px; }
.layer .seg button:not([aria-pressed="true"]) { color: var(--soft); }
.sizes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.size { display: flex; flex-wrap: wrap; align-items: center; padding: 0 2px 0 8px; border-radius: 8px; background: ${FIELD}; }
.size:focus-within { outline: 2px solid var(--hand); outline-offset: -2px; }
.size b { padding: 6px 4px 6px 0; color: var(--soft); font-weight: 500; cursor: ew-resize; touch-action: none; }
.layer .size input { height: 30px; padding: 0 4px 0 0; background: none; font-variant-numeric: tabular-nums; }
.layer .size input:focus { outline: 0; }
.layer .by { width: 100%; height: 20px; margin: -4px 0 3px; padding: 0 4px 0 0; border-radius: 5px; font-size: 11px; line-height: 14px; color: var(--soft); }
.layer .by:empty::before { content: "this number"; }
.layer .by:disabled { background: none; cursor: default; }
.so-many { display: flex; align-items: center; gap: 6px; }
.layer .so-many input { font-variant-numeric: tabular-nums; }
.stands { display: flex; gap: 6px; align-items: flex-start; }
.stands > div:last-child { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; }
.pad { display: grid; flex: none; grid-template-columns: repeat(3, 22px); gap: 2px; padding: 4px; border-radius: 8px; background: ${FIELD}; }
.layer .dot { width: 22px; height: 18px; padding: 0; justify-content: center; border-radius: 4px; }
.dot::before { content: ""; width: 4px; height: 4px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 45%, transparent); }
.dot[aria-pressed="true"]::before { width: 9px; background: var(--hand); }
.dot[aria-disabled="true"]::before { opacity: 0.35; }
.stands > div:last-child button { height: 28px; padding: 0 5px; font-size: 12px; }
.chips { display: flex; flex-wrap: wrap; gap: 5px; }
.layer .chips button { height: 27px; padding: 0 10px; border-radius: 14px; box-shadow: inset 0 0 0 1px ${LINE}; }
.layer [aria-pressed="mixed"]::after { content: "different"; color: var(--soft); font-size: 11px; }
.looks { display: flex; flex-wrap: wrap; gap: 5px; }
.looks > .chips { display: contents; }
.layer .looks input { flex: 1 1 76px; height: 27px; border-radius: 14px; }
.says { display: grid; gap: 5px; }
.says > .chips:empty { display: none; }
.late { display: flex; gap: 4px; }
.layer .late button { flex: none; padding: 0 8px; font-size: 12px; }
.layer p { margin: 0; color: var(--soft); }
.acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(38px, 1fr)); gap: 1px; margin: -2px -6px 0; padding-top: 6px; border-top: 1px solid ${LINE}; }
.layer .acts button { flex-direction: column; justify-content: center; gap: 2px; height: 46px; padding: 0; font-size: 10px; line-height: 13px; color: var(--soft); }
.acts button span { overflow: visible; }
.layer .acts button:hover { color: var(--ink); }
.popup {
  outline: 0; position: fixed; inset: auto; margin: 0; box-sizing: border-box; max-height: min(420px, calc(100vh - 16px)); overflow-y: auto;
  padding: 4px; border: 0; border-radius: 12px; background: var(--raised); color: var(--ink); font-size: 13px; line-height: 18px;
  box-shadow: 0 0 0 1px var(--edge), 0 10px 32px #00000040;
}
.popup button { width: 100%; height: 32px; padding: 0 10px 0 8px; border-radius: 8px; }
.popup button.apart { position: relative; margin-top: 9px; }
.popup button.apart::before { content: ""; position: absolute; left: 0; right: 0; top: -5px; height: 1px; background: ${LINE}; }
.popup svg { width: 18px; height: 18px; }
.popup span { flex: 1; }
.popup kbd { position: static; margin-left: 18px; font-size: 11px; }
.popup button[aria-selected="true"] { color: var(--hand); background: color-mix(in srgb, var(--hand) 14%, transparent); }
.popup button:focus-visible { outline: 0; background: color-mix(in srgb, var(--hand) 14%, transparent); }
@media (pointer: coarse) {
  .layer input, .layer textarea { font-size: 16px; }
  .popup { max-height: min(600px, calc(100vh - 16px)); }
  .layer button, .layer .pick, .popup button { height: 44px; }
  .layer .dot { width: 34px; height: 30px; }
  .pad { grid-template-columns: repeat(3, 34px); }
  .layer .chips button, .layer .looks input { height: 38px; border-radius: 19px; }
  .layer .by { height: 28px; }
}
@container (max-width: ${NARROW - 1}px) {
  .layer {
    left: 8px; right: 8px; top: auto; bottom: var(--low, 74px); width: auto; max-height: var(--high, 46%);
  }
}
`;
