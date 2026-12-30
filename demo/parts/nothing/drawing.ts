import { button, column, drawing, link, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Nothing: screen.wide(390).high(844)({
    Main: column.at("middle").states({
      "not found": {
        "No such page": title("There is no such page").at("middle"),
        Moved: text("It may have moved, or somebody has deleted it.").at("middle"),
        Home: link("Home").at("middle"),
      },
      "signed out": {
        "Who are you": title("Sign in to see this").at("middle"),
        In: button("Sign in").at("middle"),
      },
      "not allowed": {
        "Not for you": title("This isn't open to you").at("middle"),
        Whom: text("Ask Ada to let you in.").example.at("middle"),
        Ask: button("Ask to come in").at("middle"),
      },
    }),
  }),
});
