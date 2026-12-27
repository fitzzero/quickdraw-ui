// What an agent reads below `PAGE` when it works on a board: how to put pages in rows and write
// sentences beside them, without ever counting in pixels.

export const BOARD_PAGE = `On a board, put pages in rows and write sentences beside them (never in pixels):

line up "1 Start": Sign in, Sign in phone         puts pages side by side below the rest, heading at left
line up: Notes, Ideas                             a row without a heading. Same heading again reorders that row
set Help: below Sign in                           places one page: right of, left of, above, below (also on add)
write "Everyone starts here": above Sign in       writes a sentence on the board, or moves it if already there
remove "Everyone starts here"                     takes a sentence away (without quotes, remove deletes a box)

Example — add a page below another, put pages in rows, and write a sentence:
add Reset link: screen, 390 x 844, below Sign in phone
  "Send link": button
line up "1 Start": Sign in, Sign in phone
set Help: right of Sign in phone
write "Ask before changing": above Sign in
`;
