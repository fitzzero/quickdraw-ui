// Two pages with fields: one to join, and one to sign in. What stands here is only what the harbour wants to know, and what is wrong
// with it. That a label belongs to its field, which keys a phone shows, and who hears a mistake, the drawing says.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export interface Sailor {
  readonly id: number;
  readonly name: string;
  readonly phone: string;
}
export interface State {
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly street: string;
  readonly postcode: string;
  readonly city: string;
  readonly crew: readonly Sailor[];
  readonly hearsStorms: boolean;
  /** Somebody wants to see what they have typed as a password. */
  readonly isShown: boolean;
  /** What somebody has left once, or tried to send. Before that, nobody says that it's wrong. */
  readonly tried: readonly string[];
}

const NAMES = "Ben Cleo Dan Ella Finn Gia".split(" ");
const START: State = {
  ...{ name: "", email: "", password: "", street: "", postcode: "", city: "" },
  crew: [{ id: 0, name: "Ben", phone: "" }],
  ...{ hearsStorms: true, isShown: false, tried: [] },
};

/** What is wrong with each of them. The words of the drawing are good enough for most. */
const wrongIn = ({ name, email, password }: State): Readonly<Record<string, string | boolean>> => ({
  name: name.trim() === "",
  email: !/^\S+@\S+\.\S+$/.test(email),
  password: password.length < 8 && `That's ${8 - password.length} too few.`,
});
const isPhone = (phone: string): boolean => phone === "" || /^[\d +()/-]+$/.test(phone);

type Typed = "name" | "email" | "password" | "street" | "postcode" | "city";
const tryOut = (...names: readonly string[]) => {
  return ({ tried }: State): Partial<State> => ({ tried: [...new Set([...tried, ...names])] });
};
const change = (id: number, phone: string) => {
  return ({ crew }: State): Partial<State> => ({
    crew: crew.map((one) => (one.id === id ? { ...one, phone } : one)),
  });
};

const SailorRow = (
  { id, name, phone }: Sailor,
  set: Setter<State>,
): Fill<typeof Drawing, "Join.Sailor"> => ({
  "Phone label": `Phone of ${name}`,
  Phone: {
    value: phone,
    onType: (words) => set(change(id, words)),
    wrong: !isPhone(phone),
  },
  Remove: {
    says: "Remove",
    called: `Remove ${name}`,
    onPress: () => set(({ crew }) => ({ crew: crew.filter((one) => one.id !== id) })),
  },
});

export const join: Screen<State> = {
  start: () => START,
  show: (now, set) => {
    const wrong = wrongIn(now);
    const fieldFor = (name: Typed) => ({
      value: now[name],
      onType: (words: string) => set(() => ({ [name]: words })),
      onLeave: () => set(tryOut(name)),
      wrong: now.tried.includes(name) && wrong[name],
    });
    return fill(Drawing, "Join", {
      Name: fieldFor("name"),
      Email: fieldFor("email"),
      Password: { ...fieldFor("password"), shown: now.isShown },
      Show: {
        says: now.isShown ? "Hide" : "Show",
        called: now.isShown ? "Hide password" : "Show password",
        onPress: () => set(({ isShown }) => ({ isShown: !isShown })),
      },
      Street: fieldFor("street"),
      Postcode: fieldFor("postcode"),
      City: fieldFor("city"),
      Sailor: { ...each(now.crew, SailorRow, set), says: "Crew" },
      "One more": () =>
        set(({ crew }) => {
          const id = Math.max(-1, ...crew.map((one) => one.id)) + 1;
          return { crew: [...crew, { id, name: NAMES[id % NAMES.length] ?? "", phone: "" }] };
        }),
      Storms: {
        on: now.hearsStorms,
        onToggle: (hearsStorms) => set(() => ({ hearsStorms })),
      },
      Send: () => set(tryOut(...Object.keys(wrong))),
    });
  },
};

export interface SignIn {
  readonly address: string;
  readonly secret: string;
  readonly isWrong: boolean;
}
export const signIn: Screen<SignIn> = {
  start: () => ({ address: "", secret: "", isWrong: false }),
  show: ({ address, secret, isWrong }, set) => {
    const go = (): void => set(() => ({ isWrong: true }));
    return fill(Drawing, "Sign in", {
      Address: {
        value: address,
        onType: (words) => set(() => ({ address: words, isWrong: false })),
        onEnter: go,
      },
      Secret: {
        value: secret,
        onType: (words) => set(() => ({ secret: words, isWrong: false })),
        onEnter: go,
        wrong: isWrong,
      },
      Go: address === "" || secret === "" ? null : go,
    });
  },
};
