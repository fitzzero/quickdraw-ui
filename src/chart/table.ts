// A chart as a table, for whoever can't see it: a row for each lane, a column for each time below it, and one for the highest
// value. All numbers are those that were measured.
import { type Given, rangeOf, readsOf, type Tick, wordsOf } from "#chart/given";
import { clean } from "#twin/html";

const cell = (tag: "td" | "th", says: string, scope?: "col" | "row"): string =>
  `<${tag}${scope ? ` scope="${scope}"` : ""}>${clean(says)}</${tag}>`;
export function tableOf(given: Given, times: readonly Tick[]): string {
  const { lanes, says, from, step } = given;
  const { amountOf, timeOf } = wordsOf(given);
  const [first] = rangeOf(given);
  const columns = times.filter(({ at }) => at >= first);
  const reads = columns.map(({ at }) => readsOf(given, { at }).lanes);
  const heads = ["", ...columns.map((tick) => tick.says), "Highest"];
  const rows = lanes.map(({ name, of }, n) => {
    const most = of.reduce<number>((high, value) => Math.max(high, value ?? 0), 0);
    const when = of.indexOf(most);
    const highest = when < 0 ? "–" : `${amountOf(most)}, ${timeOf(from + when * step)}`;
    const cells = reads.map((lane) => cell("td", lane[n]?.says ?? ""));
    return `<tr>${cell("th", name, "row")}${cells.join("")}${cell("td", highest)}</tr>`;
  });
  const head = heads.map((one) => cell("th", one, "col")).join("");
  return `<table><caption>${clean(says)}</caption><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}
