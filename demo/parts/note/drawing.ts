import { button, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lists: screen.wide(390).high(844)({
    Head: row({
      Heading: title("My lists").rest,
      Save: button("Save"),
    }),
    List: row.many({
      Name: text("Groceries").example.rest,
      Remove: button("Remove").at("right middle"),
    }),
    Note: row.many.over("Lists").at("bottom right")({
      Says: text("Saved").example.rest,
      Undo: button("Undo").at("right middle").onlyIn("undo"),
    }),
  }),
});
