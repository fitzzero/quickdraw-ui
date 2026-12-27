import { button, drawing, field, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Dinner: screen.scrolls({
    Question: title("What do we eat tonight?"),
    Dish: row.many({
      Name: text("Soup").example.rest,
      Votes: text("2").example,
      "Me too": button("Me too"),
    }),
    Idea: field("Something else?"),
  }),
});
