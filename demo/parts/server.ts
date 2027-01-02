// Stands in for your server. Each answer takes a second, or as many milliseconds as `?after=300` says. With `?no` it says no the
// first time, as a server does that is down for a moment.
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly wrote: string;
}
const PEOPLE: readonly Person[] = [
  { id: "ada", name: "Ada Moss", wrote: "Wrote an hour ago" },
  { id: "ben", name: "Ben Hale", wrote: "Wrote yesterday" },
  { id: "cleo", name: "Cleo Finn", wrote: "Never wrote" },
];
const LOG: readonly string[] = [
  "08:15 · North gate opened",
  "09:40 · Nordlys tied up",
  "11:05 · Fuel dock opened",
  "13:20 · Low tide",
  "15:10 · Buoy lamp checked",
];

let isDown: boolean | undefined;
function answer<T>(gives: T): Promise<T> {
  const asked = new URLSearchParams(location.search);
  const [isNo, after] = [isDown ?? asked.has("no"), Number(asked.get("after") ?? 1000)];
  isDown = false;
  return new Promise((then, refuse) => {
    setTimeout(() => (isNo ? refuse(new Error("The server took too long.")) : then(gives)), after);
  });
}
export const server = {
  people: (): Promise<readonly Person[]> => answer(PEOPLE),
  delete: (id: string): Promise<string> => answer(id),
  more: (from: number): Promise<readonly string[]> => answer(LOG.slice(from, from + 2)),
};
