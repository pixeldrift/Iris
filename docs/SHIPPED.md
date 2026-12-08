# What has shipped

The README describes how each feature works; this is the record of what is built, newest first, with the design notes worth keeping.
What is still ahead is in [ROADMAP.md](ROADMAP.md).

## Most recent
- **The Garden** (formerly Overview): a level and points, streaks, personal bests, and a shelf of 48 achievements (twelve in each of four groups, which fold away) and 10 secrets that open as cards (`docs/ACHIEVEMENTS.md`);
- **A tour and daily tips**: a seven-step first-run tour (views vs. groups and people as filters, the filter line, dragging, people as tags vs. sharing) shown once to everyone and replayable from Settings, and one "did you know" tip a day (`docs/GUIDE.md`);
- **Garden icon is a trophy** (it was a bar chart); on a phone, a task panel's own Ok is hidden while a text box is being typed in, so it cannot be mistaken for the keyboard's Done;
- **One rule for drag versus scroll** (`src/ui/holdRule.ts`): a finger that rests 240 ms within 10 px picks a row, card, picture or event up; one that moves first is scrolling. Everything that is picked up by its body uses it (the day schedule was 380 ms and the pictures 280 ms with no slop); anything with a grip picks up at once;
- **Gravity view** (`src/ui/views/Gravity.tsx`, `src/core/gravity.ts`): tasks float in one tall tank of layers by size, Big at the top, then Medium, Small and Quick; unsized tasks wait in a gray fog above. Drag a bubble sideways to scale it (it eases to the nearest size with rings, a tick and a settle), hold and move it to change layer, tap to open, arrow keys step the size. Follows the current filters; tall tanks scroll.
- **A fit button between the magnifiers** (`ZoomControl`, the frame icon; no zoom percentage, since what matters is whether everything can be seen): the Pond (frames everything; lights up when bubbles are out of view; replaces the old Frame all button), Priority (bubbles back to their usual size), Timeline (back to the usual zoom), flat Spatial and 3D Spatial (fit all; their separate Fit all button is gone). The Pond's button is called Fit all too, for one name everywhere. Buttons that do something else stay at the left: **Clean up** (one button in every Spatial mode, replacing the wall's Frame all: it lays everything out afresh and offers Undo) and, on the wall, Level;
- **Task size**: Quick, Small, Medium or Big, set in a task's Priority box (choose it again to clear) or for many tasks at once; unset counts as Small. Groundwork for "what should I do next" (`docs/ROADMAP.md`);
- **Photos behind the Pond and flat Spatial**: a soft, blurred, lilac-tinted photo that stays put behind the bubbles and drifts slightly as you move; set from the view itself (Pond button, Spatial settings), a "Use for all backgrounds" checkbox, a Hazy-to-Clear slider, and removing a photo deletes it from storage, and the choice follows you from device to device (`docs/BACKDROPS.md`);
  the old charts are the Numbers tab. A switch in settings turns the achievements off.
- **Tag box:** suggests from the first letters, finds words inside names, shows the best match right above the box with the create choices as a small
  quiet row, and offers your most-used groups before you type. The List quick add suggests tags as you type, too.
- **List view:** a drag handle on every row, a shorter hold, and dragging in a priority sort sets importance.
- **Space** (flat first, with a 3D look-around and a Wall mode; `docs/SPATIAL.md`): groups and subgroups that can be moved on their own
  (*Subgroups stay attached* in settings), *Keep tidy*, resizing a group by its corner dots, *Clean up* that suits the screen (tall for a phone held
  upright), *Reset level* (the device's current attitude becomes level), a faint grid that fades out, edge dots for what is out of view, buttons that glide
  rather than jump. Items in several groups appear in each.
- **Pictures** are kept in the database (a preview inside the item, the sharp version fetched when opened).
- **Checklists** you can nest and reorder with the same drag as groups, new entries at the top, ticked entries sinking to the bottom.
- **List view** sorted by group, with fold-away headings; favorite people in your own order (the same drag).
- **The Habit type is gone**: a habit is a task that repeats (older habits convert on load and on sync).
- **Bugs and features** in the account menu: kept in the database and opened as a GitHub issue and/or posted to a chat webhook.
- **Change password** in settings and **Forgot password?** on sign-in. *The emails these rely on are not set up yet: see the roadmap.*
- **Sync that holds up:** it no longer says "Synced" while an edit has not been sent, it sends what is waiting when you leave, it survives a
  wrong device clock, and an oversized item can no longer block everyone else's edits.

## Earlier
- **Connections.** People who use Lilac can link address-book entries so details fill in and stay current. Invitations always look the same to
  the sender whether or not the address matches; only a *verified* email can be matched (a keyed hash, `IDENTITY_SECRET`); findable can be switched
  off; invitations are rate-limited (25 a day); what the other side receives is filtered on the server by what each person chose to share; a linked
  entry fills the *same* address-book entry, and unlinking removes only what they had shared (`api/_lib/connect.ts`).
- **Sharing a group.** Share from the group's menu: invite a connection or send a one-use link (14 days), *can edit* or *can view*, remove someone,
  stop sharing or leave. Each shared group is its own workspace, so tasks move in and out through ordinary sync. Tasks have *Assigned to* (the person
  is told in the bell). When sharing ends, the owner chooses whether the others may keep a copy and they choose whether to. Tested with two browsers
  against the local backend.
- **Overview.** Items finished per day, week or month, summary tiles, streaks for every repeating item, effort by group (`src/core/overview.ts`).
- **Sync and accounts.** Neon Auth (managed Better Auth), email and password; last-write-wins sync of tasks, folders and people; *Delete my account*
  and *Clear everything* behind a password re-entry (`docs/ACCOUNTS.md`).
- **Reminders and Web Push.** In-app reminders and system notifications; Web Push (VAPID) delivery when the app is closed, tested on two real phones
  installed to the Home Screen; per-device de-duplication and retry (see the README, *Notifications*).
- **Progress** (percent complete) as a slider, a count with a keypad, or a list's ticks; break points that move items between Progress columns.
- **Recurring tasks.** Daily, weekly (chosen weekdays), monthly, yearly, every n units; end dates and counts; skipping one; one bubble in the pond,
  every occurrence on the calendar, each ticked off with a streak (`src/core/recurrence.ts`).
- **Location.** A place, room or link on any item, a pin chip, a map button; quick add understands "at <place>".
- **Natural-language quick add.** "Dentist friday 2:30pm #Health", "Yoga every mon/wed/fri 7am", "remind me to call mom at 5pm", "idea: ..."
  (`src/core/quickadd.ts`, with a live preview and "Keep as typed").
- **Folder identity.** 12 flower shapes by 12 colours, so groups stay distinguishable without colour.
- **The rest:** list ordering ("My order"); the Progress view with editable stages; the calendar's endless month grid and day schedule; separate
  *Scheduled for* and *Deadline* dates with their own reminders; multi-select filters and the views/filters split; automatic urgency; the Timeline
  restyle; the pop game with Fun / Game / Delete modes, stats and a play limit; a tidier Settings.

- **Password safety** (`src/core/password.ts`): sign-up, Change password and Forgot password refuse the most common and leaked passwords (a bundled list, with "P@ssw0rd" and "password2024!" counted as "password"), runs like 12345678 or qwerty, one repeated character, and the email in the password. Sign-up asks for the password twice. Changing a password signs this device out too (and optionally the others) and opens the sign-in box. Tab works in a box opened over another (only the newest box handles the keyboard). Checked in the browser only: Neon Auth's own rules are a service setting.
- **Anti-CSRF on the sign-in door** (`api/_lib/authProxy.ts`): the only server route that carries a cookie, `/api/auth/*`, now refuses any request that changes something unless the browser says it came from the app's own address (Origin, or Referer), and refuses ones marked cross-site. Other addresses (a native shell) can be allowed with the `TRUSTED_ORIGINS` environment variable. Every other API route takes no cookie, only the `Authorization` header a forged form cannot send, so a token per form is not needed there.
- **3D Spatial sharper, titles readable over photos:** the 3D wall now draws its card textures at 2.5x (1.75x past 30 tasks, 1x past 80), allows up to 3x pixel ratio on phones and uses the best texture filtering the device offers, so cards no longer go soft or look stretched when zoomed in. Over photos, every view's titles get a wider white halo and a soft white wash behind the words (CSS `.pad-photo` for bubbles and cards, a double halo in the 3D card textures). Still to check on a real phone: the check circles at the screen's edges, where perspective stretches anything (a narrower field of view would reduce it).
- **List: sort by Size** (`Size` in the sort dropdown, biggest first, Reversed gives quickest first, unsized always last). Like Priority and Importance, dragging a row in this sort sets the property: it takes the size of the item just above where it landed (of the one below, at the very top), and a toast says so.
- **3D cards no longer stretched:** the card texture's shape (368 by 112) did not match the card in the world (1.9 by 0.66), so cards were drawn about 14% too tall: the check circles came out as ovals while the text only looked a little tall. The texture is now 368 by 128, the same shape as the card. **Level on the wall** now turns the groups about whatever is at the middle of the screen, which stays put while everything straightens around it (only checked by the existing wall tests: it needs a real camera to see).
- **Sidebar group menu is its own button:** each group row has a "⋯" button (add, share, rename, delete) beside the count, and the sidebar's counts are plain digits, not bubbles (a bubble looked like a button, and nobody found the menu behind it). Delete is no longer grey: it is rose in the little menu, and an outlined rose button in the group's options box, so it reads as available without being the main action.
- **Empty groups in the Pond keep apart:** a group with nothing in it was laid out as if it were a small bubble, so with few or no items the wide titles overlapped. Now the title is the group's size (its width and a little padding), and a name wider than its bubbles also keeps its neighbours off.
- **Spatial, 3D font and people/days boxes:** task titles in the 3D wall use the same face, weight and (proportional) size as the flat view's cards (they were a bold serif). With one person or one day selected, Spatial (flat and 3D) shows what is there in a single box named for the person or the day, the way a group's tasks are, instead of by group or loose. Moving a card in or out of such a box re-files nothing: it is a way of looking, not a group.
- **Group menu: clearer target and share icon:** while a group's "⋯" menu (or its options box) is open, that group's row is lit with a lilac ring, so it is plain which one an action will act on. Share and Sharing use a person-with-a-plus icon (adding someone to the group shares it with them).
- **No group dots on bubbles:** the small coloured dots for an item's other groups are gone from the Pond, Priority and Gravity bubbles (they sat right over the check circle; the other groups already tint the bubble's gradient). The list, Progress cards and Spatial cards keep their dots. Option if wanted later: dots spaced round the bubble's rim instead.
- **Sidebar group options button:** the count now comes first and the group's menu after it, as a raised little button with the settings icon (it was three plain dots). Every other row keeps a blank slot there, so all the counts still end in one column.
- **Counting times (goals), one way:** a task with a plain Daily, Weekly or Monthly repeat gets "Count how many times each day / week / month >" in its Progress box (where "Count items" is for other tasks), so "work out three times a week" is made where people already look for counts. The count starts over each period, on any day: each tick (on the check circle, or the + in Progress) is one more time today, the chip reads "1 of 3 this week" in every view and "Done this week" once met, and the next tick on the circle takes the latest one back. It replaces the workaround of a weekly repeat dated on the week's last day with Count items: no date is needed, and the period follows the new setting **My week begins on** (Sunday, Monday or Saturday), which the calendars follow too. The Repeat box says where to find it. A goal has no day, so it is never late and not on the calendar days; its streak counts periods in a row in which it was met. (`src/core/goal.ts`; the count is stored as `repeat.goal` with the dates in `log`.) Left for later: the calendar marking the days it was done, urgency rising as the period runs out with times left, and the Overview counting goals met.
