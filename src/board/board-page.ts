// What an agent reads below `PAGE` when it works on a board: how to put pages in rows and write
// sentences and remarks, without ever counting in pixels, and which state people see first.

export const BOARD_PAGE = `On a board, put pages in rows and write remarks (never in pixels):

line up "1 Start\\nFirst visit": Sign in, Sign in phone   row below the rest, heading at left (\\n begins a new line)
line up: Notes, Ideas                                    row without a heading; first line ("1 Start") finds a heading again
put "3 Account": above "2 Chats"                         moves a whole row with its heading (above or below)
set Help: below Sign in                                  places one page: right of, left of, above, below (also on add)
write "Everyone starts here": above Sign in              writes or moves a sentence on the board
write "Never works": at Account.Danger Zone              leaves a remark at a box
rename "1 Start": "1 Welcome"                            changes a sentence's words in place
remove "Everyone starts here"                            takes a sentence or remark away (without quotes, deletes a box)

Whoever opens the board sees the first state of a box that has something in it, such as the rows of a list. A state that
only says something, such as an error, waits until somebody presses its word. So draw the usual state first.

Example — add a page, put rows in order, and leave a remark:
add Reset link: screen, 390 x 844, below Sign in phone
  "Send link": button
line up "1 Start": Sign in, Sign in phone
put "1 Start": above "2 Chats"
write "Ask before changing": above Sign in
write "Needs email check": at Reset link.Send link
`;
