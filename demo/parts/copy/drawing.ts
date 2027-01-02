import { button, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Invite: screen.wide(390).high(844)({
    Heading: title("Invite somebody"),
    About: text("Anybody with this link can read the list."),
    Share: row({
      Link: text("https://lists.example/groceries").example.rest,
      Copy: button("Copy the link").at("right middle"),
    }),
  }),
});
