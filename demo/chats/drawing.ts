import {
  button,
  column,
  drawing,
  field,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Chats: screen.wide(390).high(844)({
    Head: row.high(56)({
      Title: title("Your chats").rest,
      New: button("New").to("Ask", "opens"),
    }),
    List: column.rest.scrolls({
      Chat: row.many.high(72)({
        Face: picture.wide(40).high(40).onlyIn("with faces"),
        Name: text("Ada").example.rest,
        Online: picture.at("middle").onlyIn("online"),
      }),
      Hint: text("No chats yet.").at("middle").onlyIn("empty"),
    }),
    Draft: field("Write a message").linesUpTo(5),
    Ask: column.wide(300).over("Chats").at("middle")({
      Topic: field("Chat title"),
      Create: button("Create").to("Ask", "closes"),
    }),
  }),
});
