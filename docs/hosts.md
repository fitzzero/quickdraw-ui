# Where an app runs

`npx --no-install quickdraw-ui build` makes one folder, `dist/`, and it's right wherever you put it: into your own server, onto Cloudflare, into an image, or to a host for plain files. Every page in it is an HTML of its own. And two short lists beside these say which address has which page, and what a browser may keep.

**Look at it before it goes out:** `npx --no-install quickdraw-ui start` sends the finished files at http://localhost:3000, as a host does that reads the two lists.

## What is in the folder

| In `dist/`                | What it is                                                           |
| ------------------------- | -------------------------------------------------------------------- |
| `index.html`              | The page at `/`.                                                     |
| `about.html`              | The page at `/about`.                                                |
| `dish/any.html`           | The page at `/dish/[id]`, for every dish.                            |
| `board/any.html`          | A document of your own, from `public/board/[id].html`.               |
| `404.html`                | `nowhere`, the page for each address that nobody has.                |
| `_headers`, `_redirects`  | [The two lists](#the-two-lists).                                     |
| `assets/`                 | All that is made of your code. What is in a file stands in its name. |
| `robots.txt`, `paper.svg` | What lies in your folder `public`, as it is.                         |

- **An HTML has the page itself in it,** with its title and [what it's about](pages.md#what-a-page-is-about). So one sees it before its script comes, also on a slow line, and whoever runs no script can read it, such as some search engines. For `/dish/[id]`, it's what the page shows [as long as nobody knows which dish](pages.md#what-a-build-writes), and its title is "A dish".
- **It names all code that its page begins with.** So a browser asks for all of that at once.

## Where the data comes from

| Your data is at           | What your app says                            | In another place                          |
| ------------------------- | --------------------------------------------- | ----------------------------------------- |
| **the same address**      | `fetch("/api/dishes")`                        | The same files, started again.            |
| **an address of its own** | ``fetch(`${process.env.PUBLIC_API}/dishes`)`` | Another build, with another `PUBLIC_API`. |

The first one is simpler: cookies work, and nobody needs CORS. Your own server does that when it also sends the pages, and so does `quickdraw-ui start` in front of it.

## In your own server

With Express, that's one line, behind everything else that your server has:

```ts
import { serve } from "@fitzzero/quickdraw-ui/node";

app.use(serve("dist"));
```

`serve` gives you a function that takes a request and a response, so Node's own server can call it just as well: [a whole app](develop.md#a-whole-app) has one in eleven lines.

- **It stands last,** because it answers every address: with a page, with a file, or with your `nowhere` and 404. What is no question for a page goes on to `next`, when there is one: a `POST`, and whatever code asks for that isn't there. With `quickdraw-core`, it comes behind `createServer`.
- **It does what [the two lists](#the-two-lists) say,** also with lines of your own. So an old address leads on here as well. And each page has one address: `/dish/7/` leads to `/dish/7`.
- **It reads the folder when it starts,** and looks for it where you start your server. After a build, start that again. Until then, everybody has all of the version before.
- **It needs nothing but Node,** so esbuild can stay in `devDependencies`.
- **It sends each text compressed,** says to a browser that it has the right one already, and sends a part of a film to whoever wants to begin in its middle.
- **What your server has said before about a page, it replaces.** With `helmet`, for example, your pages have [our policy](develop.md#what-may-run-on-a-page), and all other answers keep theirs.

## On Cloudflare

It needs no code, only a file `wrangler.jsonc` beside your `package.json`. `npx wrangler deploy` sends the folder out:

```jsonc
{
  "name": "dinner",
  "compatibility_date": "2026-12-01",
  "assets": { "directory": "./dist", "not_found_handling": "404-page" },
}
```

- **Your data has an address of its own then,** or it comes from a program that you put in front of the files. [Cloudflare's docs](https://developers.cloudflare.com/workers/static-assets/) say how that one hands on to them.
- **`/dish/7/` has the right page, but with 404,** because of the slash at its end.
- **It reads 100 lines with an `[id]` or a `*`,** and leaves out the others without a word. With more of them, the build tells you.

## In an image

This is for an app with a server of its own, such as the one in [a whole app](develop.md#a-whole-app):

```dockerfile
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/package.json /app/server.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "server.ts"]
```

- **Two files stand beside it.** `npm ci` wants the `package-lock.json` that `npm install` has written. And a `.dockerignore` keeps out what doesn't belong in there: `node_modules`, `dist`, `.git` and `.env`.
- **For the pages alone,** leave out `server.ts`, and let the last line be `CMD ["node_modules/.bin/quickdraw-ui", "start"]`. It listens at the port that `PORT` says, or at 3000, and needs no esbuild. When your data comes from another image, put its address behind that: `"start", "http://api:4000"`. So one image is right wherever you start it.
- **When a host stops an image, everybody should still get their answer.** `quickdraw-ui start` waits for them, for ten seconds at most. A server of your own has to say so itself, or it doesn't even hear the host: `process.once("SIGTERM", () => server.close())`. It takes nobody new then, and ends once all others have what they are waiting for.
- **A host that asks whether the app is well** should ask for a file, such as `/robots.txt`. In front of your server, `start` asks that one first for everything that isn't a file and that nobody opens as a page.

## At a host for plain files

Give it the folder as it is. That goes for GitHub Pages, for a bucket, and for most others. A few things are different there, because such a host only finds a file by its name:

- **`/dish/7` is the right page, but with 404.** People don't notice that: until its script comes, they see the ground of the page, and never your `nowhere`. A search engine leaves the page out.
- **It doesn't read the two lists.** So your own lines do nothing there, and the host alone says how long a browser keeps a file.
- **Below a folder of a site,** such as `https://somebody.example/dinner/`, an app doesn't run yet. It needs a name of its own.

When you can write rules for your host, these are all of them, and the first one that fits counts:

1. `/assets/…` is a file or nothing: never a page, never kept when it's 404, and kept for a year when it's there.
2. `/about` is `about.html`, and any other file is at its own name. A browser asks each time whether it still has the right one.
3. `/dish/…` is `dish/any.html`, for each line in `_redirects`.
4. `/api/…` is your server.
5. All else is `404.html`, with 404.

**Netlify** reads the same two lists as Cloudflare. Nobody has tried it yet.

## The two lists

A build writes them, so they always fit your pages. For [the app with three pages](develop.md#a-whole-app), `_redirects` has one line:

```
/dish/:a /dish/any 200
```

And this is `_headers`. By its first line, the next build knows that it may empty the folder:

```
# quickdraw-ui
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: frame-ancestors 'self'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
```

**You can add lines of your own,** in `public/_redirects` and `public/_headers`. The build puts them together with ours, and says when a host can't do what one of them asks for.

In `_redirects`, each line has an address, where that leads, and a number. The first line that fits counts, and yours come first:

```
/old /about 301
/meal/:id /dish/:id 301
/blog/* https://blog.example.com/:splat 301
```

- **`:id` is one part of an address,** and `*` is all that is left. What stood there is `:id` and `:splat` again in the second address.
- **301 leads somebody there for good,** and 302 only for now. With 200, they stay where they are, and get the page that stands at the second address.

In `_headers`, an address comes first, and below it what a host says with everything there:

```
/*
  ! Referrer-Policy
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/feed
  Content-Type: application/rss+xml
```

- **What you say takes the place of what we say** by the same name at the same address. A `!` before a name only takes ours away.
- **Another site can't show your app in a frame.** `Content-Security-Policy: frame-ancestors 'self' https://partner.example.com`, below `/*`, lets that one do it.
- **Once your whole site has https,** `Strict-Transport-Security: max-age=31536000` belongs below `/*`. A browser holds on to that for a year, so nobody but you can decide it.

## While a new version goes out

- **Everybody has the new version with the next page that they load.** What can't change is there already, and only the rest is asked for.
- **Whoever has the old one open** gets the new one as soon as they go to a page whose code they don't have yet. That page is then loaded for real, and the way back still leads to where they were.
- **Whoever comes in the middle of it** can get a page of the new version, and its code from a server that only has the old one. That page waits, asks again every two seconds, and is there by itself once all of its files are. So the order in which your servers start doesn't matter.
