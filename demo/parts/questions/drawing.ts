import { button, column, drawing, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Help: screen.wide(390).high(844)({
    Heading: title("Questions"),
    List: column.rest.scrolls({
      Entry: column.many({
        Question: button("What does it cost?").example.to("Answer", "unfolds"),
        Answer: text("Nothing for up to ten people.").example.onlyIn("open"),
      }),
    }),
  }),
});
