// What only a page with a certain word needs. Each of these words brings its own along, so an app that never says it loads nothing of that,
// and whoever asks here gets nothing.
import type { Facts } from "#bones/tree";

export { choiceKit } from "#engine/choice-kit";
export { sliderKit } from "#engine/slider-kit";
export { tableKit } from "#engine/table-kit";

/** These words, each with what does the same for a drawing without words. An app finds it behind a door of its own, such as `/draw/table`. */
export const BRINGS = {
  table: "bringTables",
  choice: "bringChoices",
  slider: "bringSliders",
} as const;
/** Which of them a box says. */
export const bringsIn = ({
  table,
  kind,
}: Pick<Facts, "table" | "kind">): keyof typeof BRINGS | undefined =>
  table ? "table" : kind === "choice" || kind === "slider" ? kind : undefined;
