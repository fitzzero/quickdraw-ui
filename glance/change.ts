// Ten kinds of change, each with its opposite, said in words that favor no form. The script
// makes the same change on the tree: that is the key.
import { Sheet } from "./sheet";
import { type Box, type Drawing, type Facts, IN_BACK_END, keeping, type Spot, spots } from "./tree";

export const CHANGES = [
  "add",
  "remove",
  "move",
  "order",
  "rename",
  "size",
  "words",
  "state",
  "wrap",
  "arrow",
] as const;
export type ChangeKind = (typeof CHANGES)[number];

/** Writes facts as a wording does. */
type Tell = (facts: Facts) => string;

/** One way of a change. */
export interface Step {
  /** How somebody asks for it. */
  readonly say: string;
  /** Does it to the tree. */
  readonly make: (drawing: Drawing) => void;
  /** The same as small changes. */
  readonly lines: (tell: Tell) => string[];
}

export interface Change {
  readonly kind: ChangeKind;
  readonly there: Step;
  readonly back: Step;
  /** The names of the boxes it changes, before and after. */
  readonly touched: readonly string[];
  /** The names of all boxes it has to do with. */
  readonly names: readonly string[];
  /** The new name and the old one. */
  readonly renamed?: readonly [now: string, before: string];
  /** The box that it puts around others. */
  readonly around?: string;
  /** Whether only round 1 asked for it like this. Its answers still have to be marked. */
  readonly isOld?: true;
}

/** A change, and how round 1 asked for it in words that had two readings. */
const both = (change: Change, old: string): Change[] => [
  change,
  { ...change, there: { ...change.there, say: old }, isOld: true },
];

/** The drawing after a step. */
export function after(drawing: Drawing, ...steps: readonly Step[]): Drawing {
  const next = structuredClone(drawing);
  for (const step of steps) {
    step.make(next);
  }
  return next;
}

/** The box with this name. A change only names boxes that share theirs with nobody. */
function at(drawing: Drawing, name: string): Spot {
  const spot = spots(drawing).find(({ box }) => box.name === name);
  if (!spot) {
    throw new Error(`no box is called "${name}"`);
  }
  return spot;
}

/** Puts a box right after a neighbor, or first. */
function putAfter(list: Box[], box: Box, neighbor: string | undefined): void {
  const index = neighbor === undefined ? 0 : list.findIndex(({ name }) => name === neighbor) + 1;
  list.splice(index, 0, box);
}

/** Puts a box last. What lies over something comes after everything else. */
function putLast(list: Box[], box: Box): void {
  const lifted = list.findIndex(({ over }) => over !== undefined);
  list.splice(lifted < 0 ? list.length : lifted, 0, box);
}

const take = ({ list, index }: Spot): Box[] => list.splice(index, 1);

interface Around {
  readonly sheet: Sheet;
  readonly spot: Spot;
  readonly name: string;
  /** The box around it, or nothing at the outermost level. */
  readonly parent: string | undefined;
  readonly before: string | undefined;
  readonly next: Box | undefined;
  /** Whether nothing gives it a place or a state of its own. */
  readonly plain: boolean;
  readonly leaf: boolean;
  /** Whether nothing points to it. */
  readonly free: boolean;
}

type Maker = (around: Around) => Change[];

const isPlain = ({ state, at: place, over, near }: Box): boolean =>
  state === undefined && place === undefined && over === undefined && near === undefined;

/** "after New chat", or "first". */
const placeOf = (before: string | undefined): string =>
  before === undefined ? "first" : `after ${before}`;
const whereOf = (before: string | undefined): string =>
  before === undefined ? "as the first box there" : `right after ${before}`;
const inOf = (parent: string | undefined): string => (parent === undefined ? "" : `${parent}.`);
const known = (names: readonly (string | undefined)[]): string[] =>
  names.filter((name) => name !== undefined);
/** Whether the drawing shows how something is said, so that a reader can copy it. */
const shows = ({ all }: Sheet, has: (box: Box) => boolean): boolean =>
  all.some(({ box }) => has(box));

const add: Maker = ({ sheet, spot, name, parent, plain, leaf }) => {
  const isBackEnd = sheet.all.some(({ box }) => IN_BACK_END.some((kind) => kind === box.kind));
  const box: Box = isBackEnd
    ? { name: "Sorrel", kind: "service" }
    : { name: "Print", kind: "button", words: "Print" };
  const copied = shows(sheet, ({ kind }) => kind === box.kind) && sheet.count(box.name) === 0;
  // "Right after Mill" could mean inside it, unless it's empty or something is around both.
  const clear = parent !== undefined || leaf;
  if (!plain || !clear || !copied || spot.box.many || sheet.lifted(spot).length > 0) {
    return [];
  }
  const { name: own, ...facts } = box;
  const inside = parent === undefined ? "" : ` inside ${parent}`;
  const words = isBackEnd ? "" : ` The screen shows "${own}" on it.`;
  return [
    {
      kind: "add",
      touched: [own],
      names: known([name, parent, own]),
      there: {
        say: `Add a ${facts.kind} called ${own}${inside}, right after ${name}.${words}`,
        make: (drawing) => {
          putAfter(at(drawing, name).list, structuredClone(box), name);
        },
        lines: (tell) => [`add ${inOf(parent)}${own}: ${tell(facts)}, after ${name}`],
      },
      back: {
        say: `Remove ${own}.`,
        make: (drawing) => {
          take(at(drawing, own));
        },
        lines: () => [`remove ${own}`],
      },
    },
  ];
};

const remove: Maker = ({ spot, name, parent, before, plain, leaf, free }) => {
  const { kind, ...rest } = spot.box;
  const only = Object.keys(rest).length === 1;
  if (!plain || !leaf || !free || !only || kind === undefined || spot.list.length < 3) {
    return [];
  }
  const article = kind === "external" ? "an" : "a";
  const inside = parent === undefined ? "" : ` inside ${parent}`;
  return [
    {
      kind: "remove",
      touched: [name],
      names: known([name, parent, before]),
      there: {
        say: `Remove ${name}.`,
        make: (drawing) => {
          take(at(drawing, name));
        },
        lines: () => [`remove ${name}`],
      },
      back: {
        say: `Add ${article} ${kind} called ${name}${inside}, ${whereOf(before)}.`,
        make: (drawing) => {
          const list = parent === undefined ? drawing.boxes : (at(drawing, parent).box.kids ??= []);
          putAfter(list, { name, kind }, before);
        },
        lines: (tell) => [`add ${inOf(parent)}${name}: ${tell({ kind })}, ${placeOf(before)}`],
      },
    },
  ];
};

const move: Maker = ({ sheet, spot, name, parent, before, plain, leaf }) => {
  const screen = sheet.outermost(spot);
  const to = sheet.all.find(
    (one) =>
      one.box !== spot.parent?.box &&
      one.box.kids !== undefined &&
      sheet.alone(one) &&
      sheet.outermost(one) === screen &&
      !one.path.startsWith(`${spot.path}.`) &&
      !spot.path.startsWith(`${one.path}.`),
  )?.box.name;
  const small = spot.list.length < 3;
  if (!plain || !leaf || small || spot.box.rest || to === undefined || parent === undefined) {
    return [];
  }
  const put = (drawing: Drawing, into: string, place: (list: Box[], box: Box) => void): void => {
    keeping(drawing, () => {
      const [box] = take(at(drawing, name));
      if (box) {
        place((at(drawing, into).box.kids ??= []), box);
      }
    });
  };
  return [
    {
      kind: "move",
      touched: [name],
      names: known([name, parent, before, to]),
      there: {
        say: `Move ${name} into ${to}, as the last box there.`,
        make: (drawing) => {
          put(drawing, to, putLast);
        },
        lines: () => [`move ${name}: into ${to}`],
      },
      back: {
        say: `Move ${name} into ${parent}, ${whereOf(before)}.`,
        make: (drawing) => {
          put(drawing, parent, (list, box) => {
            putAfter(list, box, before);
          });
        },
        lines: () => [`move ${name}: into ${parent}, ${placeOf(before)}`],
      },
    },
  ];
};

const order: Maker = ({ sheet, name, parent, next, plain }) => {
  if (!plain || !next || !isPlain(next) || sheet.count(next.name) > 1) {
    return [];
  }
  const swap = (drawing: Drawing, first: string): void => {
    const { list, index } = at(drawing, first);
    list.splice(index, 2, ...list.slice(index, index + 2).reverse());
  };
  // Without the places, some swap the names or the arrows.
  const say = `Swap the places of ${name} and ${next.name} in the layout.`;
  return both(
    {
      kind: "order",
      touched: [name, next.name],
      names: known([name, next.name, parent]),
      there: {
        say,
        make: (drawing) => {
          swap(drawing, name);
        },
        lines: () => [`move ${name}: after ${next.name}`],
      },
      back: {
        say,
        make: (drawing) => {
          swap(drawing, next.name);
        },
        lines: () => [`move ${next.name}: after ${name}`],
      },
    },
    `Swap ${name} and ${next.name}.`,
  );
};

const rename: Maker = ({ sheet, spot, name, parent }) => {
  const now = "Sable";
  if (spot.box.words === name || sheet.count(now) > 0) {
    return [];
  }
  const step = (from: string, to: string): Step => ({
    say: `Rename ${from} to ${to}. Whatever points to it still has to.`,
    make: (drawing) => {
      keeping(drawing, () => {
        at(drawing, from).box.name = to;
      });
    },
    lines: () => [`rename ${from}: ${to}`],
  });
  return [
    {
      kind: "rename",
      touched: [name, now],
      names: known([name, parent, now]),
      renamed: [now, name],
      there: step(name, now),
      back: step(now, name),
    },
  ];
};

const size: Maker = ({ spot, name, parent }) => {
  const { w, h } = spot.box;
  const way = w === undefined ? "h" : "w";
  const now = w ?? h;
  if ((w === undefined) === (h === undefined) || now === undefined) {
    return [];
  }
  const [more, less] = way === "w" ? ["wider", "narrower"] : ["taller", "lower"];
  const step = (from: number, to: number): Step => ({
    say: `Make ${name} ${to > from ? more : less}: ${to} in place of ${from}.`,
    make: (drawing) => {
      at(drawing, name).box[way] = to;
    },
    lines: (tell) => [`set ${name}: ${tell({ [way]: to })}`],
  });
  return [
    {
      kind: "size",
      touched: [name],
      names: known([name, parent]),
      there: step(now, now + 40),
      back: step(now + 40, now),
    },
  ];
};

const words: Maker = ({ spot, name, parent }) => {
  const own = spot.box.words;
  if (own === undefined || own === name) {
    return [];
  }
  const step = (to: string): Step => ({
    say: `Change the words on ${name} to "${to}".`,
    make: (drawing) => {
      at(drawing, name).box.words = to;
    },
    lines: (tell) => [`set ${name}: ${tell({ words: to })}`],
  });
  return [
    {
      kind: "words",
      touched: [name],
      names: known([name, parent]),
      there: step("Write here"),
      back: step(own),
    },
  ];
};

/** Whether a box is there only in some state, by its own or by one of the boxes around it. */
const isRare = (spot: Spot | undefined): boolean =>
  spot !== undefined && (spot.box.state !== undefined || isRare(spot.parent));

const state: Maker = ({ sheet, spot, name, parent, plain, leaf, free }) => {
  if (!plain || !leaf || !free || spot.box.rest || parent === undefined) {
    return [];
  }
  const show = (now: string): Change => ({
    kind: "state",
    touched: [name],
    names: [name, parent],
    there: {
      say: `${name} should be seen in the case called "${now}" and in no other.`,
      make: (drawing) => {
        at(drawing, name).box.state = now;
      },
      lines: (tell) => [`set ${name}: ${tell({ state: now })}`],
    },
    back: {
      say: `${name} should be seen in every case again.`,
      make: (drawing) => {
        delete at(drawing, name).box.state;
      },
      lines: (tell) => [`set ${name}: not ${tell({ state: now })}`],
    },
  });
  // A case that a neighbor has. When nobody has it, readers look for it elsewhere.
  const now = spot.list.find((one) => one.state !== undefined)?.state;
  const isShown = shows(sheet, (box) => box.state !== undefined);
  return [
    ...(now === undefined || isRare(spot.parent) ? [] : [show(now)]),
    ...(isShown ? [{ ...show("late"), isOld: true as const }] : []),
  ];
};

const wrap: Maker = ({ sheet, spot, name, parent, before, next, plain }) => {
  const pair = "Pair";
  const copied = shows(sheet, (box) => box.row === true) && sheet.count(pair) === 0;
  if (!plain || !next || !isPlain(next) || spot.parent?.box.row || !copied) {
    return [];
  }
  const fits = !spot.box.rest && !next.rest && sheet.count(next.name) === 1;
  if (!fits || spot.list.length < 3 || parent === undefined) {
    return [];
  }
  const other = next.name;
  // No noun for the new box: whatever it's called gets taken for a word of the form.
  return both(
    {
      kind: "wrap",
      touched: [name, other, pair],
      names: known([name, other, parent, before, pair]),
      around: pair,
      there: {
        say:
          `Add ${pair} where ${name} stands now, and move ${name} and ${other} into it, so that they ` +
          "stand beside one another from left to right.",
        make: (drawing) => {
          keeping(drawing, () => {
            const { list, index } = at(drawing, name);
            const kids = list.slice(index, index + 2);
            list.splice(index, 2, { name: pair, row: true, kids });
          });
        },
        lines: (tell) => [
          `add ${parent}.${pair}: ${tell({ row: true })}, ${placeOf(before)}`,
          `move ${name}: into ${pair}`,
          `move ${other}: into ${pair}`,
        ],
      },
      back: {
        say:
          `Take ${name} and ${other} out of ${pair}, one below the other where ${pair} stands, ` +
          `and remove ${pair}.`,
        make: (drawing) => {
          keeping(drawing, () => {
            const { box, list, index } = at(drawing, pair);
            list.splice(index, 1, ...(box.kids ?? []));
          });
        },
        lines: () => [
          `move ${name}: into ${parent}, after ${pair}`,
          `move ${other}: into ${parent}, after ${name}`,
          `remove ${pair}`,
        ],
      },
    },
    `Put ${name} and ${other} beside one another, from left to right, in a new box called ${pair}, ` +
      `where ${name} stands now.`,
  );
};

/** Changes where an arrow ends. */
function arrows(sheet: Sheet): Change[] {
  return sheet.drawing.arrows.flatMap(({ from, to, does }) => {
    const [start, end] = [sheet.at(from), sheet.at(to)];
    const targets = sheet.after(start);
    const others = sheet.all.filter(
      (one) => sheet.alone(one) && one !== start && !targets.includes(one),
    );
    const other = others.find(({ box }) => box.kind === end.box.kind);
    const twice = sheet.drawing.arrows.filter((one) => one.from === from && one.to === to);
    if (!other || twice.length > 1 || !sheet.alone(start) || !sheet.alone(end)) {
      return [];
    }
    const [own, old, now] = [start, end, other].map(({ box }) => box.name) as [
      string,
      string,
      string,
    ];
    const step = (before: string, next: string): Step => ({
      say: `The arrow from ${own} to ${before} should end at ${next} instead.`,
      make: (drawing) => {
        const [a, b] = [at(drawing, own).path, at(drawing, before).path];
        const arrow = drawing.arrows.find((one) => one.from === a && one.to === b);
        if (arrow) {
          arrow.to = at(drawing, next).path;
        }
      },
      lines: () => [
        `remove ${own} -> ${before}`,
        `add ${own} -> ${next}${does === "" ? "" : `: ${does}`}`,
      ],
    });
    return [
      {
        kind: "arrow" as const,
        touched: [],
        names: [own, old, now],
        there: step(old, now),
        back: step(now, old),
      },
    ];
  });
}

const MAKERS: readonly Maker[] = [add, remove, move, order, rename, size, words, state, wrap];

/** "Rename Rename to Sable" would test something else. */
const VERBS = ["Add", "Remove", "Move", "Swap", "Rename", "Make", "Change", "Put", "Take"];
const isClear = ({ names }: Change): boolean => !names.some((name) => VERBS.includes(name));

/** Every change that can be asked for in a drawing. */
function makeAll(drawing: Drawing): Change[] {
  const sheet = new Sheet(drawing);
  const pointedAt = new Set([
    ...drawing.arrows.flatMap(({ from, to }) => [from, to]),
    ...sheet.all.flatMap(({ box }) => [
      box.over,
      box.same,
      ...(box.near ?? []).map(({ to }) => to),
    ]),
  ]);
  const made = sheet.all.flatMap((spot) => {
    const { box, parent, list, index, path } = spot;
    if (!sheet.alone(spot) || box.kind === "screen" || box.over !== undefined) {
      return [];
    }
    if (parent && !sheet.alone(parent)) {
      return [];
    }
    const around: Around = {
      sheet,
      spot,
      name: box.name,
      parent: parent?.box.name,
      before: list[index - 1]?.name,
      next: list[index + 1],
      plain: isPlain(box),
      leaf: box.kids === undefined && box.same === undefined,
      free: !pointedAt.has(path),
    };
    return MAKERS.flatMap((maker) => maker(around));
  });
  return [...made.filter(isClear), ...arrows(sheet)];
}

/** Every change that a drawing allows. */
export const changes = (drawing: Drawing): Change[] =>
  makeAll(drawing).filter(({ isOld }) => !isOld);

/** What round 1 asked for in other words. */
export const retired = (drawing: Drawing): Change[] =>
  makeAll(drawing).filter(({ isOld }) => isOld === true);
