# Design system

Foundations (the tokens) and components live at the top of `style.css`. The
rest of the file composes them; Patterns says how they make a page. The UI is
mobile-first: phone and touch come first, desktop is a bonus.

## Rules

1. **Tokens only.** No raw colours, font sizes, weights, radii, shadows or
   z-indexes outside `:root`. Spacing uses `--space-*`. Off-grid values are
   for optical nudges and component geometry, such as icon sizes and badge
   offsets.
2. **Reuse a component before writing a one-off rule.** Keep the old
   class next to it when tests or mode CSS select on it, for example
   `class="songbook-trigger btn btn-primary btn-lg"`.
3. **One primary action per view.** Everything else is `btn-soft` or
   `link-button`.
4. **Every tappable thing is at least 44px and gives feedback when pressed.**
   The global `button:active` dims it. The platform's tap flash is off, so
   don't bring it back. Keyboard focus shows `--focus-ring`. No hover-only
   affordances.
5. **Anything that opens something shows it.** A row or pill that opens a
   view or sheet ends in a `forward` chevron; a heading that opens details
   ends in `chevron`. Lists you open things from are `.inset-list`; lists you
   act on (swipe, vote, reorder) are row cards. A link that leaves the app opens
   a new tab and ends in `external`, never a chevron.
6. **Status colours carry meaning.** Green is played or matched, orange needs
   a look, red is binned or an error, and purple is the brand and votes. Don't
   rely on colour alone: pair it with an icon, a dot or text.
7. **Chevrons navigate, arrows move.** `back`, `forward` and `chevron` go
   somewhere or open something; arrows only move a row (`earlier`, `later`).
8. **A visible way out, no instructions.** Every sheet has a Close or Cancel
   button. Tapping outside also closes sheets and popovers: it's a shortcut
   people already know, so don't label it. Hint only when nothing on screen
   shows the way out, as in the photo lightbox. A tap outside never throws
   away what someone typed. Escape is a desktop bonus.
9. **Small screens.** Size overlays with `max-height`/`max-width` (`dvh` for
   height) and scroll inside them. Anything pinned to an edge pads with
   `env(safe-area-inset-*)`, as in Page structure.
10. **One header for every view.** `.app-header` says where you are and what
    you can do. The way out and the night's status sit under it, in
    `.session-bar`. See Page structure.

## Foundations

| Group       | Tokens                                                                                                                         | Notes                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Brand       | `--accent`, `--accent-control`, `--accent-text`, `--accent-fill`, `--accent-soft`, `--on-accent(-muted, -divider, -confirmed)` | `--accent` fills big surfaces, `--accent-control` small ones (voted pill, switch, badge), `--accent-text` is accent as text. `--accent-fill` is the primary gradient; `--accent-bright` only feeds it. |
| Surfaces    | `--bg`, `--card`, `--surface-sunken`, `--border`, `--divider`, `--scrim`, `--scrim-strong`                                     | `--border` outlines controls and cards. `--divider` is for hairlines inside them.                                                                                                                      |
| Text        | `--text`, `--text-secondary`, `--muted`                                                                                        | `--muted` is the lightest text that passes AA.                                                                                                                                                         |
| Status      | `--confirmed(-strong, -soft, -tint)`, `--review`, `--conflict(-soft, -tint)`, `--unmatched`, `--on-status`                     | `-soft` for backgrounds, `-strong` for text on `-soft`, `-tint` for washes (swipe hints). `--on-status` is text on a status fill.                                                                      |
| Type        | `--text-micro` … `--text-3xl`, `--text-display`, `--weight-*`, `--tracking-caps/-tight`                                        | `--text-display` is the home hero's night only. Inputs never go below `--text-base`.                                                                                                                   |
| Space       | `--space-1` (0.2rem) … `--space-10` (2rem)                                                                                     | Steps of 0.2rem.                                                                                                                                                                                       |
| Radius      | `--radius-xs` 6, `-sm` 8, `-md` 12, `-lg` 16, `-full`                                                                          | Badges `xs`, inputs and menus `sm`, cards and buttons `md`, sheets and big CTAs `lg`.                                                                                                                  |
| Elevation   | `--shadow-xs`, `-card`, `-raised`, `-cta`, `-popover`, `-modal`, `-lifted`, `--aside-edge`                                     | Lowest to highest. `-raised` marks "next" and "upcoming". `-lifted` is a dragged row.                                                                                                                  |
| Layers      | `--z-lifted`, `-bar`, `-popover`, `-menu`, `-sheet`, `-lightbox`                                                               | `-bar` is the pinned add bar: over rows, under popovers.                                                                                                                                               |
| Motion      | `--duration-fast`, `--duration-base`, `--ease`                                                                                 | Animations go inside a `prefers-reduced-motion` guard.                                                                                                                                                 |
| Interaction | `--tap-min`, `--pressed-opacity`, `--disabled-opacity`, `--focus-ring`, `--press`, `--control-off`                             | `--press` tints a held control. `--control-off` is a switch's off track.                                                                                                                               |
| Layout      | `--page-max`, `--control-size`                                                                                                 | The column every view shares. Icon-buttons and the pills beside them.                                                                                                                                  |

## Components

| Class                                      | Use for                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `.btn` + `.btn-primary`                    | The view's main action.                                                                           |
| `.btn` + `.btn-soft`                       | Secondary actions such as Cancel or Close, and the second big button.                             |
| `.btn-lg`                                  | Hero actions on the page, such as Add a tune or New session. Not inside sheets.                   |
| `.btn` + `.btn-on-accent`                  | The one action on an `--accent-fill` surface, such as Request a tune on tonight's card.           |
| `.btn` + `.btn-danger`                     | Only a confirm's verb, for work nobody can get back. See Feedback.                                |
| `.link-button`                             | Text-only actions inline with content. The hit area is built in.                                  |
| `.icon-button`                             | Round, bordered icon-only button, such as the header's share and settings. Needs an `aria-label`. |
| `.app-header`                              | Every view's top: title stack, then actions. See Page structure.                                  |
| `.session-bar`                             | A session's way out and status, under the header. See Page structure.                             |
| `.badge` (`.badge-dot`)                    | A count, or a dot, on a button's corner. Status colour, and say it in the `aria-label` too.       |
| `.tap-target`                              | Grows a small control's hit area to 44px without moving the layout.                               |
| `.eyebrow`                                 | Uppercase label: section headings, kickers, the club name.                                        |
| `.popover`                                 | A panel under the header, anchored right below its actions. Set `width` per instance.             |
| `Sheet.svelte`                             | Modal dialogs. Stack actions in `.actions`: primary first, then soft.                             |
| `.field`                                   | Label, then control, then an optional `.note`.                                                    |
| `.note`                                    | Help text.                                                                                        |
| `ErrorText.svelte` (`.error`)              | A failure, led by the `error` icon. See Feedback.                                                 |
| `.callout`                                 | A tinted note: a confirmation, a status, the edit-mode notice. Set its margin per use.            |
| `.flash-note`                              | A `Notice` that retires itself, `.callout` or `.error` by its tone. See Feedback.                 |
| `.aside`                                   | An end-of-page note that isn't content, such as the room's support note. See Asides.              |
| `.inset-list`                              | Rows in one card, split by hairlines, for lists you open things from.                             |
| `.date-tile` (`.date-tile-lg`)             | Small caps label over a number, leading a row: a night's weekday and day, or a tune's page.       |
| `.numbered`                                | Numbers a list of row cards, such as the played order. Use it on an `<ol>`.                       |
| `.page-badge`, `.window-pill`, `.next-tag` | Badges and status pills. A `button.window-pill` ends in `forward` and hits at 44px.               |
| `.vote-button`                             | The thumbs-up toggle on a row: the `want` icon and the count, nothing else. See Votes.            |
| `.settings-group`                          | An `.eyebrow` naming who the settings affect, over its rows and fields.                           |
| `.setting-row`                             | A `<label>`: `.setting-text` (and `.setting-help`) on the left, its control on the right.         |
| `.switch`                                  | On/off that applies at once: `<input type="checkbox" role="switch">`.                             |
| `.disclosure`                              | A named, collapsed `<details>` with a `disclosure-chevron` in its summary.                        |

## Patterns

### Page structure

Every view is `.app-header`, then `main`, in one `--page-max` column.

1. **Header.** `.title-stack` (the club name as `.eyebrow` over the h1), then
   `.header-actions`: icon-buttons and pills at `--control-size`, settings
   last. Actions align to the top, so a title can wrap; it never truncates.
   `.title-tail` keeps a title's chevron on its last word.
2. **Header popovers** hang from the header's bottom edge, anchored right.
3. **Session bar.** First in a session's `main`: "All sessions", always
   labelled, then one status item. That's the request pill on a live night
   (a plain `span` in room mode: the room can't change the link), Edit/Done
   on a past one (organisers). It wraps rather than squeeze.
4. **Room mode** hides share and the title's chevron. The gear stays: it
   holds this phone's settings. Nothing else moves.
5. **Badges** sit inside their button: `.badge-dot` for news, a count for
   people. A count of one is only you, so it hides.
6. **Notches.** Edge padding is `max(<token>, env(safe-area-inset-*))`. The
   insets read 0 until `index.html` sets `viewport-fit=cover`.
7. **Add bar.** On a live night, organisers' Add a tune and Snap the board,
   or the room's Request a tune, pin to the bottom edge (`.manual-add`,
   `--z-bar`). While adding is shut, the bar says why instead: organisers
   also get Schedule. The session pads its bottom so the last row clears it.

### Asides

1. **Last on the page, never above the content.** An aside ends a view; it
   never sits between someone and what they came to do.
2. **Not a card, not a callout.** Sunken and borderless, so it can't pass for
   a row card. A `.callout` is for confirmations and status.
3. **Title, text, actions.** `.aside-title` leads with one `--accent` icon,
   then `.aside-text`, then `.aside-actions`: at most one `btn-soft` and a
   `link-button` to dismiss it.

### Setlist rows

1. **The page leads**, in a `.date-tile` (`.page-tile`): it's what gets
   called out to the room. Title over artist, then one muted meta line.
2. **Every queued row is equal.** Each keeps its own played and move
   buttons: tunes get played out of order, chained or ticked late. Next is a
   label and the tile's accent tint, never a bigger button.
3. **Under 380px**, organiser rows put their buttons on a line of their own
   under the title, so the title keeps the width.

### Votes

1. **Icon and count only.** A thumbs-up shows the `want` icon and how many
   want the tune ("2"), never words like "You" or "+1": rows are tight
   beside the page tile. No count until someone wants it.
2. **Filled means you're in.** The pill fills with `--accent-control` once
   you've voted; outlined in `--accent-text` otherwise. Read-only counts, such as the songbook's
   tonight tag, follow the same icon, count and fill.
3. **The label says the rest.** The `aria-label` spells out who wants it
   ("You and 1 other want this one"), since the pill alone can't.

### Settings

1. **Put a setting where its effect lives.** The gear holds this phone's
   settings only. A control that changes the session for everyone sits where
   that session's status shows, such as the request link behind its pill,
   and says in its help text that it affects everyone.
2. **Prefer no setting.** If a sensible default or the situation can decide,
   don't ask. The API owns scan tuning, and runner-up matches show only where
   the reader was unsure.
3. **Changes apply at once.** No Save button. While a shared change saves, its
   control is disabled; a failure shows as `.error` under it.
4. **Pick the control by the choice:** on/off is a `.switch`, never a bare
   checkbox; a long list is a `<select>`; free text is a `.field`.
5. **Short label, effect underneath.** Add a `.setting-help` line when the
   label doesn't say what happens. Offer "Use default" once a value is
   overridden.
6. **Rare settings go in a named `.disclosure`**, collapsed by default.

### Feedback

1. **Two tones.** Info is `.callout`: what a tap did, or why it couldn't.
   Error is `ErrorText` (`.error`), led by the `error` icon: something failed
   or can't happen. No success tone: the change shows itself. No warning tone:
   orange is for rows that need a look.
2. **Pick the place by where it happened and how long it lasts.**
   - **Field error:** under the control that failed, in its sheet.
     `role="alert"`. Stays until the next try or edit.
   - **Section flash:** `.flash-note` at the top of the list a tap changed,
     from `notices.requests` or `notices.songbook`. `aria-live="polite"`.
     Retires itself; the next one replaces it.
   - **Page line:** `notices.session` under `.session-bar`, `notices.home`
     under the header at home. `role="status"`. For a state, not a tap; clears
     when it's resolved or on leaving the view. Never at the bottom of the
     page.
   - **Confirm:** a `Sheet`, only before losing work nobody can get back; skip
     it when there's an undo or nothing to lose. The title asks, a `.note`
     says what goes and what stays, `.btn-danger` names the loss, `.btn-soft`
     keeps the work.
3. **Copy.** What happened, then what to do: two short sentences at most.
   Never raw error text or codes; log those with `console.warn`. Whimsical is
   fine, errors included, as long as it stays clear.

## Dark mode

The phone's setting decides: `@media (prefers-color-scheme: dark)` redefines
the colour and shadow tokens on `:root`, and `color-scheme: light dark` darkens
native inputs. Components never get dark-only rules; if one breaks on dark, it
needs a token, not an override.

- **Three purples.** In light they're one value. In dark, `--accent`
  (`#4f1aa3`) stays deep for big fills, `--accent-control` (`#7e52d9`) is bright
  enough that a small "on" outshines "off", and `--accent-text` (`#c6a6ff`) is
  the only accent that reads as text on `--card`. Text on a light surface
  inside an accent fill, like `.btn-on-accent`, keeps `--accent`.
- **Surfaces** are warm violet-black: `--bg` `#16131b`, `--card` `#221d28`.
  `--surface-sunken` (`#100d14`) is darker than `--bg`, so tiles read as
  recessed; asides add `--aside-edge` so they don't vanish.
- **Text** is `#ece7f1`, `#c4bdcb` and `--muted` `#9d95a6`, all AA on `--bg`
  and `--card`.
- **Status** lightens: green `#6cc070`, orange `#ffa048`, red `#f25e52`. Their
  fills take `--on-status` (dark) text.
- **Elevation.** `--shadow-card`, `-raised` and `-modal` open with a 1px ring
  (`--border`, or purple for raised), since shadows barely show on dark.
- `theme-color` in `index.html` has one `<meta>` per scheme, matching `--bg`.

## Exceptions

The scan overlay (`.scan-*`) and the photo lightbox sit on top of a photo and
use their own dark violet palette on purpose, in both schemes. The lightbox's
close icon is `--accent`, not `--text`, as its button stays near-white.
