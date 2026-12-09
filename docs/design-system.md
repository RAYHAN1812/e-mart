# Design systems

Both systems share brand colours from settings (`--brand-*` CSS variables) and differ in density, type and radius.

| Token           | Shop (`.theme-store`)                        | Admin (`.theme-admin`)           |
| --------------- | -------------------------------------------- | -------------------------------- |
| Base font size  | 16 px                                        | 14 px                            |
| Headings        | Fraunces (soft, optical size), medium weight | Inter, semibold                  |
| Body and UI     | Inter                                        | Inter                            |
| Bangla          | Anek Bangla (fallback on every stack)        | Anek Bangla                      |
| Radius          | 12 px                                        | 6 px                             |
| Page background | White with ivory surface panels              | Cool grey `#F6F7F7`, white cards |

## Colours (defaults)

| Role                    | Hex       | Use                                                                                      |
| ----------------------- | --------- | ---------------------------------------------------------------------------------------- |
| Primary (Jamdani Green) | `#0F3D3E` | Buttons, header band, links, active nav                                                  |
| Accent (Saffron Gold)   | `#E3A335` | Ratings, "New" badges, secondary call to action                                          |
| Surface (Ivory)         | `#FAF6EE` | Image wells, search field, panels                                                        |
| Ink                     | `#1A1A1A` | Text                                                                                     |
| Sale (Terracotta)       | `#BD5038` | Flash sales, discounts. Darkened from `#C4553B` to pass WCAG AA with white text (4.8:1). |

A unit test checks that every default text and background pair meets 4.5:1.

## Rules

- **One signature element:** the scalloped awning edge (`awning-edge` utility) from the Pasara mark. Use it at most once per screen.
- **Prices** use tabular figures, integer paisa in code, and South Asian grouping (`৳1,25,000`).
- **Motion:** only in response to the user (hover zoom on product images, opening menus). Reduced-motion is respected.
- **Stock and status colour:** warning for low stock, destructive for out of stock; order statuses map to tones in `src/lib/order-status.ts`.
- **Sample content** must say "Sample". No invented statistics or reviews.
