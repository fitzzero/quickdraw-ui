# Several pages

The app says which page belongs to an address, and goes from one to the next. This is all of it, for a list of dishes, a page for each of them, one about the app, and one for an address that leads nowhere.

## What they share

One drawing can hold many screens. What all of them show is drawn once, beside them, and each screen says where it goes:

```ts
import { drawing, link, row, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Bar: row({
    Dishes: link("Dishes"),
    About: link("About"),
  }),
  "All dishes": screen.scrolls({
    Bar: same("Bar"),
    Question: title("What do we eat tonight?"),
    Dish: row.many({ Name: link("Soup").example }),
  }),
  "One dish": screen.scrolls({
    Bar: same("Bar"),
    Name: title("Soup").example,
    How: text("Cut all of it, and boil it.").example,
  }),
  "About us": screen({
    Bar: same("Bar"),
    Hello: title("We are hungry"),
  }),
  "Not found": screen({
    Bar: same("Bar"),
    Sorry: title("There is nothing here"),
  }),
});
```

**With a drawing for each page,** the code of a page can come when somebody goes there, with an `import()`. What they share then has a file of its own, `export const bar = row({ ... })`, and each drawing begins with `Bar: bar`. [One look](looks.md#one-look-for-several-drawings) can be for all of them.

## From an address to its page

```ts
import { each, type Fill, fill, type Filled } from "@fitzzero/quickdraw-ui/draw";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play, type ShowOptions } from "@fitzzero/quickdraw-ui/web";
import Drawing from "./drawing";

const dishes = [
  { id: 1, name: "Soup", how: "Cut all of it, and boil it." },
  { id: 2, name: "Pancakes", how: "Stir it, fry it, and turn it once." },
];

// The bar on the page at this address.
const barAt = (path: string): Fill<typeof Drawing, "Bar"> => ({
  Dishes: { to: "/", on: path === "/" },
  About: { to: "/about", on: path === "/about" },
});

// What the tab says there, and the page itself.
function pageAt(path: string): [tab: string, page: Filled] {
  const Bar = barAt(path);
  const dish = dishes.find(({ id }) => path === `/dish/${id}`);
  if (dish) {
    return [dish.name, fill(Drawing, "One dish", { Bar, Name: dish.name, How: dish.how })];
  }
  if (path === "/") {
    const Dish = each(dishes, ({ id, name }) => ({ Name: { says: name, to: `/dish/${id}` } }));
    return ["Dishes", fill(Drawing, "All dishes", { Bar, Dish })];
  }
  return path === "/about"
    ? ["About", fill(Drawing, "About us", { Bar })]
    : ["Not found", fill(Drawing, "Not found", { Bar })];
}

const element = document.getElementById("app") as HTMLElement;
const [tab, first] = pageAt(location.pathname);
document.title = tab;
const page = play(element, first, { skin: withoutNames(bones), at: history.state });
```

- **Every address has to answer with the same HTML,** because somebody can open each of them, or load it again. `npx vite` does that by itself, and esbuild with `--serve-fallback=index.html`. Many hosts for plain files take a copy of it that is called `404.html`. In there, the address of the script begins with a slash: `src="/main.js"`.
- **What lives longer than a page stands outside of them,** such as who is signed in, or what the server has said. When it changes, show the page once more: `page.show(pageAt(location.pathname)[1])`. Only what is different changes then, and everybody stays where they are.
- **What belongs to one page only** is the state of a `Screen`, as in [the small app](../README.md#use-it-in-an-app). `page.show` takes one of those as well, and its state begins anew each time. When several pages have one, each with another state, call `page.show` for each of them by itself. The compiler can't take them all from one function.

## From one page to the next, and back

`page.show(next)` puts another page into the place of this one.

```ts
function show(at: ShowOptions["at"]): void {
  const [tab, next] = pageAt(location.pathname);
  document.title = tab;
  page.show(next, { at });
}
function go(address: string): void {
  history.replaceState(page.place(), "");
  history.pushState(null, "", address);
  show("start");
}
addEventListener("popstate", ({ state }) => show(state ?? "start"));
element.addEventListener("click", (event) => {
  const { target, button, ctrlKey, metaKey, shiftKey, altKey } = event;
  const link = target instanceof Element ? target.closest("a") : null;
  const isPlain = button === 0 && !(ctrlKey || metaKey || shiftKey || altKey);
  if (link?.href && isPlain && !link.hasAttribute("download") && link.origin === location.origin) {
    event.preventDefault();
    go(link.href);
  }
});
```

- **Whoever goes on begins at the start of the next page,** with the focus on its title. In a list that scrolls from the end, that's its last entry. What both pages have stays where it is, such as the list in a sidebar.
- **Whoever goes back is where they were,** at the same row and with the same thing in focus, because the app keeps `page.place()` with the address. That's plain data. The rows can come up to two seconds later, and others can have come above them. It also says from where they looked at [a scene](scenes.md) or a chart behind the page.
- **When both pages have a scene or a chart behind them, one flies** [from the first to the second](scenes.md#from-one-page-to-the-next).
- **The engine leaves a link to the browser,** so one that nobody takes loads the whole page anew. An app that has several pages takes the press itself, as the last lines do. `element` is the one that `play` got, also in a shadow root. A link [in a text](code.md#a-link-in-a-text) goes the same way.
- **The address keeps all of the link,** also what stands behind `?` and `#`. `pageAt` only gets the path here. An app that shows something else for another `?` hands on `location.search` as well.
- **Only a plain press is yours,** and so is Enter. With Ctrl, Shift or the middle button, somebody wants the page in another tab or window. That, a download and a link to another origin are the browser's.
