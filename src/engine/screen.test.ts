import { expect, it, vi } from "vitest";
import { drawing, fill, screen, text } from "#draw/index";
import { open, type Screen, type Setter } from "#engine/screen";

const Counter = drawing({ Counter: screen({ Count: text }) });
interface State {
  readonly count: number;
  readonly name: string;
}
const counter: Screen<State> = {
  start: () => ({ count: 0, name: "Ada" }),
  show: ({ count }) => fill(Counter, "Counter", { Count: String(count) }),
};
const more = ({ count }: State): Partial<State> => ({ count: count + 1 });

/** Opens a screen, and hands out the function with which its state changes. */
function opened(on: Screen<State> = counter): {
  set: Setter<State>;
  says: () => string;
  close: () => void;
  onChange: () => void;
} {
  let set: Setter<State> = () => undefined;
  const onChange = vi.fn();
  const follow = (setter: Setter<State>): (() => void) => {
    set = setter;
    return on.follow?.(setter) ?? (() => undefined);
  };
  const { show, close } = open({ ...on, follow }, onChange);
  const says = (): string => (show().values as { Count: string }).Count;
  return { set: (change) => set(change), says, close, onChange };
}

it("changes its state from what is true at that moment", () => {
  const { set, says } = opened();
  // Two presses before the page has been shown again. Both count.
  set(more);
  set(more);
  expect(says()).toBe("2");
});

it("tells about a change, and only when there is one", () => {
  const { set, onChange } = opened();
  set(({ name }) => ({ name }));
  set(() => ({}));
  expect(onChange).not.toHaveBeenCalled();
  set(more);
  expect(onChange).toHaveBeenCalledOnce();
});

it("shares nothing with another one of the same", () => {
  const [one, other] = [opened(), opened()];
  one.set(more);
  expect([one.says(), other.says()]).toEqual(["1", "0"]);
});

it("leaves nothing behind when it closes", () => {
  const stop = vi.fn();
  const { set, says, close, onChange } = opened({ ...counter, follow: () => stop });
  close();
  expect(stop).toHaveBeenCalledOnce();
  // An answer from a server that comes too late.
  set(more);
  expect(onChange).not.toHaveBeenCalled();
  expect(says()).toBe("0");
});

it("starts with live data when that is there at once", () => {
  const { says } = opened({
    ...counter,
    follow: (set) => {
      set(() => ({ count: 7 }));
      return () => undefined;
    },
  });
  expect(says()).toBe("7");
});

it("refuses to change its state while it's being shown", () => {
  const { show } = open<State>(
    {
      ...counter,
      show: (now, set) => {
        set(more);
        return counter.show(now, set);
      },
    },
    () => undefined,
  );
  expect(show).toThrow("A screen can't change its state in `show`.");
});
