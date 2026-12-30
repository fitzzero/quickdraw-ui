import {
  button,
  column,
  drawing,
  field,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lists: screen.wide(390).high(844)({
    Head: row({
      Heading: title("My lists").rest,
      New: button("New list").to("New one", "opens"),
    }),
    List: text("Groceries").example.many,
    "New one": column.wide(320).over("Lists").at("middle")({
      Ask: title("A new list"),
      Name: field("What is it called?"),
      Wrong: text("There is one with that name already.").for("Name").onlyIn("wrong"),
      Answers: row.at("right")({
        Cancel: button("Cancel").to("New one", "closes"),
        Make: button("Make it").to("New one", "closes"),
      }),
    }),
  }),
});
