# Design

Minimal: black, white and warm greys, with a green board. The source of truth
is `src/theme.ts`.

## Color

| Token  | Light   | Dark    | Use                             |
| ------ | ------- | ------- | ------------------------------- |
| bg     | #FAFAF8 | #121211 | Page                            |
| paper  | #FFFFFF | #1B1B19 | Cards, dialogs, fields          |
| subtle | #F3F2EE | #232321 | Hover, info boxes               |
| border | #E7E5DF | #2C2C29 | Thin borders                    |
| text   | #18181B | #EDEDEA | Text                            |
| muted  | #6B6A65 | #9C9B95 | Secondary text                  |
| ink    | #18181B | #EDEDEA | Main buttons, links, focus ring |

Board: #EEEED5 / #7C9A5E. Move ratings keep their own colors
(`src/constants.ts`).

## Type and shape

- Small text comes in four sizes: 0.75, 0.8, 0.875 and 0.95rem.
- Inter; headings 600–650 with tight spacing; no all-caps buttons.
- Corners: buttons 8px, fields and alerts 10px; cards and dialogs 14px.
- Flat: thin borders, no shadows except on dialogs.

## Behaviour

- Buttons press in slightly; clickable cards change color on hover.
- Keyboard focus always shows a ring in the text color.
- Reduced-motion settings turn animation off.
