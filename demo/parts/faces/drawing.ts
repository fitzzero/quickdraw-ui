import { button, drawing, picture, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Crew: screen.wide(390).high(844)({
    Heading: title("Watch tonight"),
    Who: row({
      Face: picture.many.wide(36).high(36),
      More: text("and 3 more").example.at("left middle").onlyIn("more"),
    }),
    Join: button("Join watch").at("left"),
  }),
});
