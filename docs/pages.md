# Several pages

An app says which page stands at which address. All else about going there is right by itself: a press on a link, Back, the title in the tab, and code that comes only when somebody goes there. This is all of it, for a list of dishes, a page for each of them, and a week that only whoever is signed in can see.

## What they share

One drawing can hold many screens. What all of them show is drawn once, beside them, and each screen says where it goes:

```ts
import {
  button,
  column,
  drawing,
  field,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Bar: row({
    Dishes: link("Dishes"),
    Week: link("Our week"),
    Who: text("Ada").example,
  }),
  "All dishes": screen.scrolls({
    Bar: same("Bar"),
    Question: title("What do we eat tonight?"),
    Find: field("Find a dish"),
    Dish: row.many({ Name: link("Soup").example }),
  }),
  "One dish": screen.scrolls({
    Bar: same("Bar"),
    Name: title("Soup").example,
    How: text("Cut all of it, and boil it.").example,
  }),
  Weeks: column({
    Before: button("The week before"),
    After: button("The week after"),
  }),
  Meals: column.rest.scrolls({
    Called: title("Week 1").example,
    Meal: row.many({ Name: text("Soup").example }),
  }),
  "Our week": screen({
    Bar: same("Bar"),
    Both: row.rest({ Weeks: same("Weeks").wide(200), Meals: same("Meals") }),
  }),
  "Our week phone": screen({
    Bar: same("Bar"),
    Meals: same("Meals"),
    Weeks: same("Weeks"),
  }),
  "Signed out": screen({
    Bar: same("Bar"),
    Please: title("Sign in to see your week"),
  }),
  "Not found": screen({
    Bar: same("Bar"),
    Sorry: title("There is nothing here"),
  }),
});
```

**With a drawing for each page,** what they share has a file of its own, `export const bar = row({ ... })`, and each drawing begins with `Bar: bar`. [One look](looks.md#one-look-for-several-drawings) can be for all of them.

## A page

```ts
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Now, type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
import Drawing from "./drawing";

const dishes = [
  { id: 1, name: "Soup", how: "Cut all of it, and boil it." },
  { id: 2, name: "Pancakes", how: "Stir it, fry it, and turn it once." },
];
// What all pages share. Nobody knows who is here before the server has said it, and null is nobody.
type Shared = { me?: string | null };

const bar = ({ me, here }: Now<Shared>) => ({
  Dishes: { to: app.to("/"), on: here.path === "/" },
  Week: { to: app.to("/week"), on: here.path === "/week" },
  Who: me ?? "",
});
const all: Page<Shared, "/?find"> = {
  tab: "Dishes",
  show: ({ find = "", ...now }, set) =>
    fill(Drawing, "All dishes", {
      Bar: bar(now),
      Find: { value: find, onType: (words) => set(() => ({ find: words || undefined })) },
      Dish: each(
        dishes.filter(({ name }) => name.includes(find)),
        ({ id, name }) => ({ Name: { says: name, to: app.to("/dish/[id]", { id }) } }),
      ),
    }),
};
const one: Page<Shared, "/dish/[id]"> = {
  tab: ({ id }) => dishes.find((dish) => `${dish.id}` === id)?.name ?? "Not found",
  show: (now) => {
    const dish = dishes.find(({ id }) => `${id}` === now.id);
    if (!dish) return nowhere;
    return fill(Drawing, "One dish", { Bar: bar(now), Name: dish.name, How: dish.how });
  },
};
const nowhere: Page<Shared> = {
  tab: "Not found",
  show: (now) => fill(Drawing, "Not found", { Bar: bar(now) }),
};
```

- **A page says what stands in the browser's tab, and what to show.** Both can follow from `now`, so the tab says "Soup" on the page of the soup, also when that name comes later.
- **`now` has all that is true there:** what the pages share, such as `me`, the words of the address, such as `id`, and in `here`, where somebody is. No name can mean two things, or it's red. `here.path` is written like `app.to` writes it, so a bar can compare the two.
- **`Page<Shared, "/dish/[id]">` says for which address it is.** From that, the compiler knows `now.id`. `[id]` can be any one part of an address, and `now.id` is whatever somebody has written there. So a page looks whether there is such a thing, and in the address of a request it stands as `encodeURIComponent(id)`.
- **A page can have a state of its own.** That comes third, `Page<Shared, "/dish/[id]", { isOpen: boolean }>`, and `start` says how it begins, as for [any screen](code.md#a-page-with-a-state). It also gets what was true when somebody went from this address the last time: `start: (now, before) => ({ isOpen: before?.isOpen ?? false })`. On the very first page, `now` only has there what the app's own `start` says, because a build can have written that page. So whatever follows from `me` belongs into `show`.
- **Live data comes from `follow`.** It begins when somebody comes, and what it gives back runs when they go. When something that it has taken out of `now` is another one, it ends and begins anew: `follow: (set, { id }) => server.onDish(id, (dish) => set(() => ({ dish })))`. An object is another one as soon as it's a new one, even with the same in it. So hand on the same one as long as nothing in it has changed.
- **`app.to` writes the address of a page.** A page that isn't there is red, with the names of those that are. Every word comes back as it was, but for `..`, `.` and an empty one: a browser takes those for folders, so they lead elsewhere.
- **When `show` gives another page, that one stands in its place,** as `nowhere` does for a dish that nobody knows. The address stays, and once there is such a dish, one sees it. Make that page once, as here, and not inside of `show`: a new one each time begins anew each time, and what somebody has typed there is gone.

## What stands behind the `?`

```ts
const week: Page<Shared, "/week?at"> = {
  tab: "Our week",
  show: (now, _, step) => {
    if (now.me === null) return signedOut;
    // Somebody can write anything there.
    const number = Number(now.at) || 1;
    const go = (to: number) => () => step(() => ({ at: `${to}` }));
    const own = {
      Bar: bar(now),
      Weeks: { Before: number > 1 ? go(number - 1) : null, After: go(number + 1) },
      Meals: { Called: `Week ${number}`, Meal: each(dishes, ({ name }) => ({ Name: name })) },
    };
    return now.here.wide ? fill(Drawing, "Our week", own) : fill(Drawing, "Our week phone", own);
  },
};
const signedOut: Page<Shared> = {
  tab: "Sign in",
  show: (now) => fill(Drawing, "Signed out", { Bar: bar(now) }),
};
```

- **The address names what can stand there,** `"/week?at"` or `"/week?at&view"`. It's in `now` like everything else, as a word, or as `undefined`. Whatever else is there, such as `?from=mail`, stays there.
- **`set` changes it, as it changes a state.** So a search is in the address, and somebody can send it to others. The address says it once they have rested for half a second, or after two at the latest, because a browser takes only so many changes in a while.
- **`step` changes it so that Back takes it back.** That's for what one goes through, such as weeks.
- **A page can have one screen for a phone and one for a desk.** `here.wide` says from which of the app's `widths` on this window is, and below all of them it's 0. When a window gets wider, whatever somebody has typed or opened stays, and so does the focus. For that, both screens have it as the same part, like `Weeks` and `Meals` here.

## All of them

```ts
async function askWho(set: Setter<Shared>): Promise<void> {
  const answer = await fetch("/api/me");
  const me = answer.ok ? await answer.text() : null;
  set(() => ({ me }));
}
const app = pages(
  { "/?find": all, "/dish/[id]": one, "/week?at": week },
  {
    nowhere,
    skin: withoutNames(bones),
    widths: [900],
    follow: (set) => void askWho(set),
  },
);
app.play(document.getElementById("app") as HTMLElement);
```

- **With [our own program](develop.md),** `app` stands in `src/app.ts`, with `export` before it, and the last line isn't needed. Then `npx --no-install quickdraw-ui dev` shows all of it, without any HTML. The next line is for whoever has another bundler.
- **Every address has to answer with the same HTML,** because somebody can open each of them, or load it again. `npx vite` does that by itself, and esbuild with `--serve-fallback=index.html`. Many hosts for plain files take a copy of it that is called `404.html`. In there, the address of the script begins with a slash: `src="/main.js"`. With our own program, each page has an HTML of its own, and [that folder is right at every host](hosts.md).
- **`nowhere` stands at every address that no page has.** For one with any number of parts, such as `/help/a/b/c`, it can look at `here.path` and show another page. That path is as the browser writes it, with `%20` for a space. A link to such an address is the browser's, as one to another site: it loads the app anew.
- **An app below a folder** has that in each of its addresses: `"/shop/dish/[id]"`.
- **What the pages share lives as long as the app does.** `follow` is its live data. When something has to be there from the first moment on, `start` says how that begins. Any other code changes it with `app.set`. And when `follow` finds out at once that somebody has to sign in first, `app.replace` sends them there before any other page is asked for.
- **`play` says when the first page is there,** and gives back what [the one for a single page](code.md) does, but for `show` and `place`: `const page = await app.play(element)`.
- **`keeps` says what this device remembers of what the pages share:** `keeps: { look: ["day", "night"], isFolded: [true] }`. Each name takes a word, a number or `true` and `false` in `Shared`, and lists what may stand there. When `app.set` puts one of these in, it goes into `localStorage` under the name of your app in `package.json`, or under the folder that all of its addresses share, and another open tab follows by itself. When somebody chooses what `start` begins with anyway, or `app.set` clears it on sign-out, nothing stays stored. Where `localStorage` is forbidden, the app still runs.
- **`here.isDark` says whether the device asks for dark pages,** also while the page is open. So an app with separate looks for day and night needs no `matchMedia` of its own: `skin: ({ look, here }) => ((look ?? (here.isDark ? "night" : "day")) === "night" ? () => import("./night") : day)`.
- **`skin` can be a file that comes later,** `() => import("./evening")`, and so can what `skin: (now) => …` gives back. When an app has [several drawings](looks.md#one-look-for-several-drawings), `skin` on `pages` can give what all of them share, and each `Page<Shared, "/dish/[id]", State, Look>` says `skin: (_now, look) => look.dish`. Once the look's file and its [`fonts`](looks.md#where-a-look-says-something) are there, a change after a press on the page sweeps across it as a wave from that press, and updates the ground and `<meta name="theme-color">` around it.

## What a page is about

Many search engines only read the HTML of a page, and so does whoever shows a link to it, such as a chat. `about` is for them. Nobody sees any of it on the page:

```ts
const aboutUs: Page<Shared> = {
  tab: "Who we are",
  about: {
    says: "Two friends who cook every evening, and write down how.",
    picture: "/kitchen.jpg",
    is: { "@type": "Organization", name: "Dinner", foundingDate: "2026" },
  },
  show: (now) =>
    fill(Drawing, "One dish", { Bar: bar(now), Name: "Who we are", How: "We cook every evening." }),
};
```

- **One sentence alone is enough:** `about: "Two friends who cook every evening."` A page without any works as well.
- **`picture` stands beside a link to the page.** `"/kitchen.jpg"` lies in `public`. Whoever shows it stands elsewhere, so they need to know where your app is: `PUBLIC_SITE=https://dinner.example`, in `.env` or wherever you call the build. Without that, the build says which pages lack their picture. With it, each page also has its one address in its HTML.
- **`is` says the same as data,** in the words of [schema.org](https://schema.org). With a `Recipe`, for example, a search can show how long it takes. For several things, it's a list. If you want the compiler to know all of these words, take the package `schema-dts` for that: `is: soup satisfies Recipe`.
- **`isPrivate: true` keeps a page out of every search.** That's all it does: who may see what is on it, your server says.
- **It can follow from what is true on the page,** as `tab` does: `about: ({ id }) => ...`. But [a build writes it](#what-a-build-writes), and one HTML is for all dishes. So it says what is right for each of them, and whatever still has `[id]` in it is left out.

## What a build writes

[Our own program](develop.md#finished-files) writes each page into its HTML, for a phone and for each of the app's `widths`. So one sees it before its script comes, and whatever somebody does there counts as soon as that is there. For this, the build runs the page once in Node: `start`, `show`, `tab`, `skin` and `about`, but never `follow`.

- **A page knows less then.** What all of them share is what the app's own `start` says. `now.id` is `"[id]"`, whatever can stand behind a `?` is `undefined`, and no data has come yet. So show then what is there in any case, and [that the rest is on its way](data.md). When `show` gives `nowhere` for a dish that isn't there, as above, one only sees the ground of the page until the script comes.
- **In the browser, `[id]` is the word of the address at once,** also in a link. But what your code has made of it is still what it was: `Number(now.id)` is `NaN` there. And a picture whose address has that word in it only comes with the script.
- **What `keeps` and `here.isDark` can change is there from the first picture on.** The build tries only the values of `keeps` and `here.isDark` that `start`, `show`, `tab` or `skin` really read. What `start` begins with by day and at night stands right in the HTML, so somebody who has chosen nothing loads no extra file. Where another choice changes the look, the words or the layout, the build puts only that difference into `/assets`, and the lines in the head show it before the first picture, asking only for the code and the `fonts` of that look.
- **What only a browser knows besides `keeps` and `here.isDark`, a build doesn't:** something that your own code reads out of `localStorage`, for example, or `navigator.language`. When a page asks for that right away, its HTML stays empty, and the build says which line it was. It also runs on the day of the build. As soon as the script is there, all of that is right. If it shows another page then, such as one to sign in, what somebody has done on the first one is gone with it.

## The code of each page can come later

Write `"/week?at": () => import("./week")` in the place of the page, and in that file `export default week`. Then its code comes when somebody goes there, or as soon as the mouse, a finger or the focus is on a link to it.

- **`app` has a file of its own then,** `export const app = pages(...)`, because every page takes it from there for its links. `main.ts` only calls `app.play`.
- **While you develop with [our program](develop.md#when-you-save-a-file),** a page with a file of its own changes in the open window, and everything that somebody has typed or opened there stays.
- **While it's on its way, one can use the page before it.** After a second, `here.goingTo` has the address that somebody is going to, for a bar that says so.
- **After a new version of your app, the files of the old one are gone.** Then the address is loaded for real, but only once a server answers, and a request for a page's code that gets no answer at all recovers the same way after eight seconds. That asks for the address and for the app's own scripts and style sheets past the browser's cache, so a strict policy needs `connect-src 'self'`. When the first page lacks its code, that's tried five times, in about a minute. If it still doesn't come, `play` says why, so an app can tell somebody.
- **A mistake in the code of a page keeps that one away,** on the way back as well, and the page before it stays at its own address. The console says why.

## From one page to the next, and back

- **Whoever goes on begins at the start of the next page,** with the focus on its title. In a list that scrolls from the end, that's its last entry. What both pages have stays where it is, such as the list in a sidebar. Another page begins at its start as well when its link has a `#`.
- **Whoever goes back is where they were,** at the same row and with the same thing in focus. So is whoever loads the page again, or gets the tab back that they have closed. The rows can come up to two seconds later, and others can have come above them. The browser keeps all of that with the address, in `history.state`.
- **The link of the page that somebody is on** begins that one anew, at its start.
- **When both pages have a scene or a chart behind them, one flies** [from the first to the second](scenes.md#from-one-page-to-the-next).
- **Only the last press counts,** however long a page takes to come.
- **Only a plain press on a link to one of the pages is the app's,** and so is Enter. A link [in a text](code.md#a-link-in-a-text) goes the same way. With Ctrl, Shift or the middle button, somebody wants the page in another tab or window. That, a download, a `target`, and every other address are the browser's. An app that wants to open other sites beside itself listens for such a press on its own, on `window` and with `{ capture: true }`, so that it hears of it first. Whatever it takes with `preventDefault` is left alone here.
- **Any other press can go somewhere, too:** `app.go("/dish/[id]", { id })`, for example from a thing in a scene. With `app.replace` the next page takes the place of this one, so Back doesn't lead here again. That's for the page of a new dish, once it's saved. Steps that somebody has made on this page stay behind it, because nobody can take those away from a browser. So a form that Back mustn't lead into changes its parts with `set`, and not with `step`.
- **A page that only leads somebody elsewhere** does that in `follow`: `follow: () => void app.replace("/")`. Back doesn't lead to it either. In `show`, `start`, `tab` and `skin` it's too early for that, and the console says so.
- **A button that closes a page leads to the one before it:** `Close: () => app.back() || app.replace("/")`. Steps that somebody has made on this page don't count, and on the page before they are where they were. Whoever has come from elsewhere, such as from a mail, gets the second one, and so does whoever has made more steps here than their browser keeps, which is fifty in most of them. `here.from` has the address of the page before, for a sign-in at another site that has to lead back there.
- **Whoever has typed something that isn't saved** finds it when they come back, if `start` takes it out of `before`. That holds for the last fifty addresses, and until the page is loaded for real, as after a new version of your app. What mustn't be lost belongs on a server, or into `localStorage`. For a page that gets closed, add a `beforeunload` of your own.
- **`app.reload()` loads the page for real,** as a browser's own button does, but only once a server answers. Whoever goes to another page by then gets that one, and it's loaded for real as well. That's for whatever only a new page can put right, such as when somebody else has signed in: nothing of what the pages have kept is left.

## With a router of somebody else

You have one already? Then keep it, and leave `/web/pages` out. All that it needs from here is on the page that `play` gives back:

- `page.show(next, { at: "start" })` puts another page into the place of this one, with the focus on its title.
- `page.place()` says where somebody is, before they go on. It's plain data, so keep it with the address, such as in `history.state`.
- `page.show(next, { at })` with that brings them back to it. `play` takes the same `at` for the first page.
