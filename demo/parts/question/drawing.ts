import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lists: screen.wide(390).high(844)({
    Heading: title("My lists"),
    List: row.many({
      Name: text("Groceries").example.rest,
      Delete: button("Delete").to("Question", "opens"),
    }),
    Question: column.wide(320).over("Lists").at("middle")({
      Ask: title("Delete “Groceries”?").example,
      Then: text("Nobody can bring it back."),
      Wrong: text("That didn't work. Try again.").onlyIn("wrong"),
      Answers: row.at("right")({
        Keep: button("Keep it").to("Question", "closes"),
        "Do it": button("Delete it").example.to("Question", "closes"),
      }),
    }),
  }),
});
