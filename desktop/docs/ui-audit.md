# Desktop UI audit

Source: the screenshots in `screens/` before the redesign and the screenshot of the running app (900 wide, dark, no data).

## All screens

| Problem | Fix |
|---|---|
| Spacing values are mixed (5, 6, 10, 36, 40) | One scale: 4, 8, 12, 16, 24, 32 |
| Cards use 16 and 24 padding | One card style: 16 padding, 1px line, radius 10 |
| Pages are centred with different widths, so left edges move between screens | App pages are left aligned and share one width rule |
| Headings are built differently per screen | One page title style with an optional line under it |
| The destructive button has no hover | Hover state on every button |
| Grid, list and table text is mostly one size and colour | Title 22, section 14 semibold, body 13, caption 12 muted |

## Sidebar

| Problem | Fix |
|---|---|
| The app name looks like a menu entry | Header with app mark and name, a divider below, aligned with the menu icons |
| No icons | System symbol for every menu entry |
| "Remove" looks like navigation | Move it to the last section of Settings |
| "Theme" label and three boxed buttons at another indent | Move to Settings as one segmented control |
| Nothing says whether tracking works or who is connected | One connection line: dot, state, name. It opens Tools |

## Usage

| Problem | Fix |
|---|---|
| Three cards of unequal width with empty space at the bottom | Three equal cards, height fits the content |
| The full-height highlight behind "Today" reads as a huge bar | No highlight. Only the label marks today |
| No grid or value axis, wide bars | Light grid lines, value axis, thin bars |
| No data: empty chart, seven zeros, notice squeezed between cards, dead area | One empty state inside the chart card with the next step. The card takes the remaining height |

## Sent data (renamed Activity)

| Problem | Fix |
|---|---|
| Four typed filters, the date needs `YYYY-MM-DD` | Date and Tool dropdowns, Account and Project autocomplete |
| No way to reset the filters | "Clear" button, only when a filter is set |
| "Claude Code" is cut to "Claude Co..." at 900 | Wider Tool column |
| "Not available" wraps to two lines in the Tokens column, and in the Project column at 720 | "N/A" where the column is too narrow |

## Status (renamed Tools)

| Problem | Fix |
|---|---|
| "Turn on tracking" sits below the path, far from its status pill | Pill and the one action in a right column |
| Name, account, place and path have nearly the same weight | Tool name leads, the rest is muted caption |
| "Last sent" is a stray line under the last card | Move to Settings, Connection |

## Settings (new)

| Problem | Fix |
|---|---|
| Theme, connection details and removal have no home | Appearance, Connection (cloud address, person, last sent), then "Remove from this laptop" |

## Remove confirmation

| Problem | Fix |
|---|---|
| Buttons are detached to the right of the card | Buttons stay with the card, left aligned to it |
| Cancel returns to Status | Cancel returns to Settings |

## Setup, Tools on this laptop, Data that is recorded, Installation result, Removal result

| Problem | Fix |
|---|---|
| Setup has no app mark | Same app mark as the sidebar |
| Spacing above the step heading is off the scale | 32, same heading style as app pages |

The text of what is recorded is unchanged.
