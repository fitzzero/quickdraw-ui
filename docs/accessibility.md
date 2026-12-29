# Whoever can't see the page

What one sees is a picture, but real HTML lies on top of it. The keyboard, a screen reader and the search of the browser only know that HTML. So most of what they need is there by itself, and the rest is on this page.

## What comes by itself

- **Each box is the element that it looks like.** A `button` is a button, a `link` is a link, a `field` is a field, a `toggle` is a switch, and whatever is `.many` is a list with its entries. A plain box called [`Main`, `Nav`, `Header` or `Footer`](drawing.md#names-and-addresses) is that part of the page.
- **The first title on a page is its main one,** and all others come below it.
- **Everything works with the keyboard.** Tab goes from one thing to the next. A list with rows that one can press is only one stop: in there, the arrow keys go from row to row, and Home and End to the first one and the last one.
- **A dialog takes the focus and gives it back,** and a menu does so for whoever opens it with the keyboard. With an `onClose`, Escape closes both, and a button says whether its menu is open.
- **The focus is always somewhere:** on the title of [the next page](pages.md#from-one-page-to-the-next-and-back), and [where one goes on](code.md#where-the-focus-goes) when something goes away.
- **What somebody has set on their device counts:** less motion, by day or by night, and colors of their own.

## Which name one hears

| What it is                             | What it's called                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| A button, a link, a field and a switch | Its words, from the drawing or from `says`. Without any, like its box                                          |
| A picture                              | What `says` says. With `""`, nobody hears of it. Without anything from code, like its box                      |
| A list                                 | Like its box, such as "Dish". With `{ ...each(dishes, DishRow), says: "Dishes" }`, code gives it a better name |
| A dialog                               | Like the first title in it. Without one, like its box                                                          |
| A box that scrolls                     | Like its box                                                                                                   |

So give your boxes names that anybody can hear.

## What you say yourself

**Nothing that appears is read out by itself:** not "Saved", not a new message, and not that a list couldn't come. For that, the HTML of the app has one more element, beside the one that `play` gets. It's there from the beginning, and nobody sees it:

```html
<div id="news" role="status" style="position: fixed; clip-path: inset(50%)"></div>
```

Whatever code writes in there gets read out:

```ts
const news = document.getElementById("news") as HTMLElement;
news.textContent = "The dishes couldn't come.";
```

- **`<html lang="en">` says how to read the words,** and `document.title` on which page one is.
- **For whoever wants larger words,** `larger` from `/skin` makes a skin with them. A browser says how much larger:

```ts
const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
play(element, dinner, { skin: larger(skin, size / 16) });
```

- **A look can make words hard to read.** [garden/README.md](../garden/README.md#what-every-look-has-to-hold) has what each look of ours has to hold.
- **A few things are missing so far,** also for a password: [What it can't do yet](../README.md#what-it-cant-do-yet).
