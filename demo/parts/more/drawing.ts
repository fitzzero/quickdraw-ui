import { button, column, drawing, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Log: screen.wide(390).high(844)({
    Heading: title("Harbour log"),
    List: column.rest.scrolls({
      Entry: text("08:15 · North gate opened").example.many,
      Wrong: text("More couldn't come. Try again.").onlyIn("wrong"),
      More: button("Show more").onlyIn("more"),
    }),
  }),
});
