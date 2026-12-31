import { fill, link, words } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import closed from "./closed";
import Drawing from "./drawing";

interface State {
  readonly name: string | null;
  /** What the address said when the page began. */
  readonly called: string;
  readonly eaten: number;
  readonly note: string;
  readonly draft: string;
  readonly said: readonly string[];
  readonly isOpen: boolean;
}
const dish: Page<Shared, "/dish/[id]", State> = {
  tab: ({ id }) => `Dish ${id}`,
  about: ({ id }) => ({
    says: `All about dish ${id}`,
    is: { "@type": "Recipe", name: "</script><script>window.sneaked = 1</script><!--" },
  }),
  start: ({ id }) => ({
    name: null,
    called: id,
    eaten: 0,
    note: "",
    draft: "",
    said: [],
    isOpen: false,
  }),
  show: (now, set) => {
    if (now.id === "gone") {
      return closed;
    }
    const close = () => set(() => ({ isOpen: false }));
    return fill(Drawing, "One dish", {
      Bar: bar(now),
      Name: `Dish ${now.id}`,
      Photo: { src: null, says: now.id },
      // Nobody has to write a word here as an address needs it.
      Order: { to: `/order/${now.id}` },
      Called: {
        value: now.name ?? `Dish ${now.id}`,
        onType: (name) => set(() => ({ name })),
      },
      // A build doesn't know that yet, so this gets another color.
      Own: { to: now.here.path, on: now.id === "7" },
      Eat: () => set(({ eaten }) => ({ eaten: eaten + 1 })),
      Eaten: `${now.called} has been eaten ${now.eaten} times`,
      More: () => set(() => ({ isOpen: true })),
      Options: now.isOpen ? { Freeze: close, Share: close, onClose: close } : null,
      Note: { value: now.note, onType: (note) => set(() => ({ note })) },
      Noted: now.note || "Nothing",
      Taste: words(
        "Is it ",
        link("too salty", () => set(({ said }) => ({ said: [...said, "Too salty"] }))),
        "?",
      ),
      Say: {
        value: now.draft,
        onType: (draft) => set(() => ({ draft })),
        onEnter: () => set(({ draft, said }) => ({ draft: "", said: [...said, draft] })),
      },
      Said: now.said.join(", ") || "Nothing",
    });
  },
};
export default dish;
