import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Boat {
  readonly id: number;
  readonly name: string;
  readonly berth: string;
}
interface Step {
  readonly id: number;
  readonly isGap: boolean;
}
interface State {
  readonly at: number;
  readonly isPhone: boolean;
}

const [PER_PAGE, PAGES] = [3, 20];
const BOATS: readonly Boat[] = Array.from({ length: PER_PAGE * PAGES }, (_, k) => ({
  id: k + 1,
  name: `Boat ${k + 1}`,
  berth: `Pier ${Math.floor(k / 10) + 1}`,
}));

function pagesAround(at: number, count: number): readonly number[] {
  const near = [1, at - 1, at, at + 1, count].filter((n) => n >= 1 && n <= count);
  return [...new Set(near)].sort((a, b) => a - b);
}

const BoatRow = ({ name, berth }: Boat): Fill<typeof Drawing, "Boats.List.Boat"> => ({
  Name: name,
  Berth: berth,
});
const StepRow = ({ id, isGap }: Step, at: number): Fill<typeof Drawing, "Boats.Nav.Step"> => ({
  is: isGap ? "gap" : null,
  Page: { to: `#page-${id}`, says: `${id}`, on: id === at },
});
const sliceAt = (at: number): readonly Boat[] => BOATS.slice((at - 1) * PER_PAGE, at * PER_PAGE);
const endsOf = (at: number) => ({
  Before: { to: at > 1 ? `#page-${at - 1}` : "", called: "Previous page" },
  After: { to: at < PAGES ? `#page-${at + 1}` : "", called: "Next page" },
});
function deskOf(at: number): Fill<typeof Drawing, "Boats"> {
  const numbers = pagesAround(at, PAGES);
  const steps = numbers.map((n, k) => ({ id: n, isGap: n > (numbers[k - 1] ?? 0) + 1 }));
  return {
    Boat: { ...each(sliceAt(at), BoatRow), says: "Boats" },
    ...endsOf(at),
    Step: { ...each(steps, StepRow, at), says: "Pages" },
  };
}
const phoneOf = (at: number): Fill<typeof Drawing, "Boats phone"> => ({
  List: { Boat: { ...each(sliceAt(at), BoatRow), says: "Boats" } },
  ...endsOf(at),
  Where: `${at} of ${PAGES}`,
});

export const app: Screen<State> = {
  start: () => ({ at: 1, isPhone: false }),
  follow: (set) => {
    const narrow = matchMedia("(max-width: 700px)");
    const tell = (): void => {
      const asked = Number(/^#page-(\d+)$/.exec(location.hash)?.[1]);
      const at = asked >= 1 && asked <= PAGES ? asked : 1;
      set(() => ({ at, isPhone: narrow.matches }));
    };
    tell();
    addEventListener("hashchange", tell);
    narrow.addEventListener("change", tell);
    return () => {
      removeEventListener("hashchange", tell);
      narrow.removeEventListener("change", tell);
    };
  },
  show: ({ at, isPhone }) =>
    isPhone ? fill(Drawing, "Boats phone", phoneOf(at)) : fill(Drawing, "Boats", deskOf(at)),
};
