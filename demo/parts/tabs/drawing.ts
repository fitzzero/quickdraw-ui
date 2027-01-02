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
  Settings: screen.wide(390).high(844)({
    Heading: title("Account"),
    Ways: row({
      Mine: button("Mine").to("My name", "shows"),
      Team: button("Team").to("Members", "shows"),
      Plan: button("Plan").to("Current plan", "shows"),
    }),
    Pane: column.rest.scrolls.states({
      mine: {
        "Name label": text("Your name").for("My name"),
        "My name": field("Ada Moss").takes("name"),
      },
      team: {
        Members: text("Five people share this place.").example,
        Invite: button("Invite somebody").at("left"),
      },
      plan: {
        "Current plan": text("Free for up to ten people."),
      },
    }),
  }),
});
