# The tour and the tips

**Built.** A first-run tour for the ideas that make the rest of the app easy, and a small tip about something easy to miss, at most one a day.

## The tour

Seven cards, each pointing at the real thing on screen (`src/guide/content.ts` has the words, `src/ui/Tour.tsx` the spotlight). It opens the phone's menu for the steps that point into it, shows one group's filter on the way, and puts the view and filter back when it ends. Skip, Escape and Done all end it for good; Settings has **Take the tour** to play it again.

1. A quick look around (nothing pointed at).
2. **Views change how you look.** The same tasks, shown another way; switching never changes them.
3. **Groups and people are filters.** Tap one and every view shows only its tasks.
4. **Days are filters too.** The week in the sidebar: tap a day to see only that day; drag a task onto one to give it that date (it appears on the calendar).
5. **This line shows your filter.** The path in the top bar; tap a part to step back out.
6. **Drag instead of opening.** Drop a task on a group, person or day in the sidebar (and reorder or move in lists, boards and the Pond).
7. **People are tags too.** Putting @someone on a task only labels it: nothing is shared, nobody is told.
8. **Sharing is its own step.** Share is on a group; Assign is inside a task; both are chosen on purpose. Said honestly: a task put in a shared group is seen by that group's members (after a few seconds' grace, with an Undo).

Reminders are held back while the welcome or the tour is up (and until the tour has been seen), then go off as normal.

Who sees it: everyone, once, including people who were already using the app. It waits for the welcome (the "this is sample data" card) to be dismissed. What it remembers is on the device (`lilac-guide`: seen, tips on or off, tips shown, day of the last tip).

### Tagging a person is not sharing

Checked in the code: a person on a task (`personIds`) is local to the task and sent nowhere on its own. Sharing is a group's `workspaceId` (set only from the Share dialog); assigning is `assigneeIds` (set only from Assign in the task). The one path that shares without a share dialog is putting a task *in a shared group*, which is what a shared group is, and the tour says so.

### Putting a task in a shared group

The one way something is shared without a dialog is by putting a task in a shared group, so that is guarded too (`src/sync/holds.ts`, `headsUp` in `src/sync/share.ts`). When a task newly lands in a shared group (dragged, tagged, or made inside it), it is held back from the server for 7 seconds, and a message says "Sharing “Buy milk” with Sam and Alex (Home) in a moment." with an **Undo** that takes it out of the group. Nobody else sees it, or is told, in that time; Undo means they never do. Who is in the group is asked fresh at that moment. If nobody else is in it yet, nothing is held or said. What was already in a shared group when the app opened, or arrives from someone else, is never held (holds begin after the first sync of the session).

## The tips

`TIPS` in `src/guide/content.ts`, in order, one a day, starting the day after the tour. Never over a dialog or an open task. A tip has Got it, Another tip and Stop tips; Settings has the Tips switch and **Show the tips again**. When they have all been shown, there are no more.

To add one: add `{ id, text }` to `TIPS` (new ones come up after the ones already seen). Only write what is true of the app now.

## Tests

`src/guide/content.test.ts` (words and the due rule), `e2e/tour.spec.ts` (steps, skip, replay, phone, tips). Every other browser test starts with the tour and tips switched off (`playwright.config.ts` seeds `lilac-guide`).
