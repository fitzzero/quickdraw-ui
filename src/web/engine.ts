// All that draws a page: the painter with its letters, the layout of the engine, and the rows that glide. It's a script of its own
// and comes behind the page, because the browser shows that by itself. So nobody imports this file but `easel.ts`, with `import()`,
// and nothing that a page needs before that may only be in here. When it doesn't come, the page stays as the browser draws it.
export { isHidden, newPainter } from "#web/painter";
export { Picture } from "#web/picture";
