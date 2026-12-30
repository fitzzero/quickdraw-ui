import {
  button,
  column,
  drawing,
  link,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  List: screen.wide(240).high(800)({
    Heading: title("Parts to take"),
    Parts: column.rest.scrolls({
      Part: link("A question").example.many,
    }),
    Ways: row({
      Way: button("See it").example.rest.many,
    }),
    Looks: column({
      Look: button("Bones").example.many,
    }),
  }),

  "List phone": screen.wide(390).high(120)({
    Parts: row.scrolls({
      Part: link("A question").example.many,
    }),
    Choices: row.scrolls({
      Way: button("See it").example.many,
      Look: button("Bones").example.many,
    }),
  }),

  Code: screen.scrolls.wide(800).high(800)({
    Heading: title("A question").example,
    File: column.many({
      Head: row({
        "Its name": title("drawing.ts").example.rest,
        Copy: button("Copy").example,
      }),
      Lines: row.scrolls({
        Line: text("export default drawing({").example,
      }),
    }),
  }),
});
