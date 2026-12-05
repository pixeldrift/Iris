# Lilac

A calm, floating to-do list with many ways of seeing the same tasks. Soft glass,
creamy and pastel vibes, a pond you can click to plant a thought. PWA prototype of a
future native iPhone app.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # core logic tests (fast)
npm run test:e2e   # browser tests (slow: run the ones for what you touched, e.g. `npx playwright test e2e/board.spec.ts`)
npm run build      # type-check + production build to dist/
```

Deploy: import the repo in Vercel (framework preset Vite). Add to Home Screen on
iPhone to install it as an app. Data lives on the device, and syncs to your account when you are signed in
(see [docs/ACCOUNTS.md](docs/ACCOUNTS.md)). CI runs the types and unit tests on what lands on `main`; the slow browser
tests run weekly or by hand from the Actions tab (see [docs/TESTING.md](docs/TESTING.md)).

## What's in the prototype

**Views** (the purple card in the left sidebar):
- **Pond**: the free canvas, bubbles floating on water. Click the water to add a thought. When bubbles are out of view, the fit icon between the magnifiers (it lights up)
  pulses, and a small soft glowing dot (in the bubble's colour, flat like the dots on the Priority axes) rides along the frame for each
  bubble wholly out of view, where a line from the middle of the pond to that bubble crosses it. A dot fades in when its bubble leaves
  the screen and out when it comes back (a bubble even partly on screen has none); tap one to glide there.
- **List**: sortable rows, swipe a row to delete it, drag to tag or schedule. Each shows its group, its day and where it is.
  *My order* lets you drag a row to any spot, with a purple line showing where it lands.
- **Progress**: stages side by side (Not started, In progress, Completed, or your own per group, with the pencil at the top).
  Drag a card to another stage and drop it anywhere in the list, with a purple line showing where it lands (no spot given
  puts it at the top); the purple + in a stage's header opens a box to add one at the top. A card that is part way shows a
  thin progress bar (and its count, like 12/20).
  - **Percent complete.** Every task and list has a *progress* from 0 to 100% (the Progress box in its details panel). It is
    worked out one of three ways: the **slider**; for a list, the **entries ticked off** out of all of them (the slider is then
    read-only); or a **count** you keep yourself, *items completed* out of *total items* ("graded 12 of 20 essays", "read 30 of
    45 chapters"), with a − / + tally counter and number boxes that open a keypad (digits, clear, backspace, Done). A count
    sets the percent, and the percent sets the count if the slider is moved.
  - **Column break points.** In the stage editor (the pencil), each column has a percent: the point at which an item enters it.
    The first is always 0% and the last 100%; the ones between are yours to set (evenly spaced until you do). The percents
    belong to the *places* in the row, not to the column names: dragging a column to reorder it leaves the percents where they
    are. They also rise strictly, so a middle one is limited to between its neighbours. Left alone, the second column starts at
    1% (any progress at all gets an item out of Not started), and any others are spread evenly up to 100.
  - **Both ways.** Dragging a card to a column (or choosing its Stage, or ticking it done) sets its progress to that column's
    break point (a count follows: 100% is all of them done). Changing the progress (slider, count, ticks) moves the item to
    the column that percent reaches. With the default 0 / 1 / 100, the first tick of a list, or any count above zero, starts it.
- **Space** (3D): your groups and tasks hang around you in a soft virtual room. Turn your phone to look around (it asks for motion access
  when you start; or just drag), pinch to zoom, tap a task to open it or its circle to tick it off, tap a group's name to turn to it,
  hold a task or group and drag to move it (places are remembered). *Back* returns to the view you came from. The settings button chooses
  the background (the room, your camera, or a 360-degree photo), motion or touch only, and 3D or a simple flat canvas (used automatically
  when WebGL is unavailable). It is orientation only, not room-scale tracking; see [docs/SPATIAL.md](docs/SPATIAL.md).
- **Priority**: the Eisenhower plot; drag a task around to set how much it matters and how urgent it is.
- **Calendar**: month (an endless grid: drag it to scroll, the arrows slide a whole month), week, and day (a list, or a
  schedule by the clock with events as tall as they last, drag to move or stretch). Items with no day wait under the days.
- **Timeline**: a Gantt of dated items; drag bars to shift them, drag the ends to stretch, pinch to zoom in to hours.
- **Overview**: what got finished, streaks, where the effort went, and your pop stats.

Every view respects the selected filter (a group, person, day, or several). Fold the card with its arrow and the views become
a row of icons.

## Notifications (reminders that reach you when the app is closed)

Reminders show as cards inside Lilac while it is open, and as phone/computer notifications even when it is closed. Events can have
several alerts before they start; other items have one reminder for the day and one for the deadline. Tapping a notification
opens that task. The *Push Notifications* switch is in Settings (and a small copy sits at the bottom of the bell's notifications
list); it needs you to be signed in, and the browser's permission.

### How it works (technical note)

- **Two delivery paths.** While the app is open, `ReminderHost` (`src/ui/Reminders.tsx`) checks the clock every 10 seconds and
  shows the card, sound and a system notification through the service worker. While it is closed, the server pushes the same
  reminders using standard Web Push (VAPID), so there is no third-party push service to sign up for.
- **Subscribing.** Turning the switch on asks the browser for permission, subscribes with the service worker's `PushManager`
  using the public key from `POST /api/push` (`action: 'config'`), and saves the subscription (its address and keys, plus the
  device's time zone) in the `push_subscriptions` table. Turning it off, or opening the app, unsubscribes or refreshes it
  (`src/sync/push.ts`). A dead address (the browser answers 404/410) is deleted on the next send.
- **Sending.** `GET /api/remind` (`api/remind.ts`, guarded by `Authorization: Bearer $CRON_SECRET`) runs one sweep
  (`api/_lib/push.ts`): for each subscribed person it reads their tasks (from every workspace they belong to), works out which
  reminders and event alerts have come due, and sends one push per device with the `web-push` library. It only reads tasks, never
  changes them. The app's own `reminded` / `alertsDone` flags (synced like any other field) stop a reminder being pushed after
  the open app already showed it, and a 30-second grace gives it a moment to do so.
- **Deduplicated, retryable delivery.** Each reminder/device pair has a key in `push_sent`; the sweep claims it before
  sending, so overlapping sweeps cannot both send to the same device. A successful send stays claimed, a dead address (404/410)
  is removed, and a temporary failure releases only that device's claim so the next sweep can retry without resending to devices
  that already succeeded. `GET /api/remind` reports `sent`, `removed`, and `failed` counts. Anything more than 2 hours overdue
  is skipped (not worth a buzz), and `push_sent` rows are pruned after 3 days.
- **Time zones.** Event times are wall-clock times ("9:00"), so the server converts them in each device's own zone (`rezone`).
- **Shared logic.** The reminder rules live in `src/core/reminders.ts` and are used by both the app and the server. The server
  runs a bundled copy, `api/_lib/core.gen.js` (made by `npm run bundle:core`, committed), because Vercel's Node runtime does not
  load the app's extensionless TypeScript imports; a unit test fails if the copy is out of date.
- **Service worker.** `public/sw.js` has the `push` handler (shows the notification, tagged per task so duplicates collapse) and
  the `notificationclick` handler (focuses the app and opens the task).
- **Caveats.** The sweep runs once a minute at best, so a push can arrive up to about a minute late. iPhone only delivers push to
  a Lilac that was added to the Home Screen (iOS 16.4+). Delivery has been tested here only with the server logic and a local
  database, not on real phones.

### Setting it up (once)

1. Run `node scripts/vapid.mjs` (after `npm install`) and copy its four lines into Vercel > Settings > Environment Variables:
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (use your own `mailto:`), `CRON_SECRET`. Redeploy.
2. Run `db/schema.sql` in the Neon SQL editor (adds `push_subscriptions` and `push_sent`; run each statement whole).
3. Something has to call `GET /api/remind` about once a minute with the header `Authorization: Bearer <CRON_SECRET>`.
   Vercel's free plan only runs cron jobs daily, so use a free pinger such as cron-job.org (every minute, with that header).
   A 401 means the header is wrong, 503 the keys are missing, 500 usually the tables are missing.
4. On each device: sign in, open Settings and switch *Push Notifications* on. On iPhone, first Share > Add to Home Screen and
   open Lilac from there.
5. Only if you change `src/core/reminders.ts`: run `npm run bundle:core` and commit the result.

### Knowing when reminders stop (so they never fail silently)

Each good sweep saves a heartbeat in `job_status` (run `db/schema.sql` again for the table). From it:
- **People are told.** Anyone signed in with alerts on sees "Alerts are paused for now" (a small notice, and a line under *Push Notifications* in Settings)
  when there has been no good sweep for 6 minutes. The app asks every 10 minutes while it is in view (`POST /api/push`, `action: 'status'`).
- **You are told, even from your phone.** Set `ALERT_WEBHOOK_URL` (a Discord or Slack incoming webhook; `FEEDBACK_WEBHOOK_URL` is used if it is not set).
  After 3 failed sweeps in a row the sweep sends you the error, and the first person whose app notices a stoppage sends you a message too, at most once
  every 6 hours.
- **An outside watcher catches what the server cannot.** Make a free check at healthchecks.io (period 1 minute, grace 5 minutes, send alerts to your
  email or chat) and set `HEALTHCHECK_URL` to its ping address. Every good sweep pings it and a failed one pings `/fail`, so you hear about it when the
  pings stop, even if the whole server or database is down. Also turn on the failure emails in your pinger (cron-job.org).

## The mental model (keep this in mind)

**Views and filters are two separate things.** The purple *View* card in the
sidebar chooses *how* you view your tasks (Pond, List, Progress, Priority, Calendar, Timeline,
Overview). Everything below it, under *Filter*, chooses *what* you look at. Each
works on its own: any filters work on any view, and the breadcrumbs under the view's
name always shows what filters are active. "Filter: Everything › School › English".
Selecting *Everything*, clears all filters. The setting *Switching views
resets filters* starts each view from Everything instead of keeping the filter.

**Groups are tags, not folders.** A group does not contain anything. It is a
filter. Choosing a group shows the tasks carrying that tag, in whichever view you are
on. The tree only organizes the tags themselves (School › English), so a group
shows its own tasks and those of the groups under it. The relationship works in
either direction. Add a tag to an item, or drag an item onto a tag. Both do the
same thing.

Make your own tree (hover a group for + / rename /
delete, double-click to rename, drag a group onto another to nest it). Drag any
task onto a group to tag it, or onto a day under *This week* to schedule it.
In a task's panel, type in the tag box: it fuzzy-matches existing groups
("engilsh" finds English 101), and offers **+ Create** for anything new
(`School/Essays` creates a nested path).

**Pond.** Click the water to create a task, and it ripples across all your tasks.
Task bubbles float gently, and grow with importance. Toggles in your user settings control
sizing, drifting, and sound options.

**Group flowers.** Every group has a flower icon and a color. New groups cycle through 12 flower shapes and
8 colors automatically. Tap a group's flower to change its icon, color, name, or delete it.
The artwork is editable SVG in `src/assets/flowers/`; `/#flowers` shows the whole set.

**People.** Add people in the sidebar (type details, or pick *one* contact from your address book where
the browser supports it, or import a shared `.vcf` card). Tag them on tasks with `@name`. Write "Call
Sarah" or "Email Dr Patel" in a task and Lilac links an existing contact or offers to add one (or "No
thanks"). The bubble then gets a one-tap Call / Text / Email link.

**Pond navigation.** Drag the water to wander, scroll the mouse wheel (or pinch) to zoom about the cursor (Shift + wheel slides the view), *Frame all* to bring
every bubble back. *Gather by* chips (groups, when, weight, kind, people, stage) make related bubbles
float together. In *Free* mode, related bubbles lean toward each other. On mobile, a sliver of the sidebar
stays beside the pond. Tap it, or drag a bubble onto it, to open the drawer and drop the bubble into a group.

**Planning days.** *Scheduled for* (the day you'll do it, an outlined circle ○) is separate from *Deadline* (when it has to be done,
a filled circle ●), and each has a reminder of its own. Both show on the calendar with those same circles (a finished task is
faded with a tiny tick, and leaves the calendar with its other date unless *Show completed tasks* is on). Dropping a task on a weekday sets the *Scheduled for* date. Unfinished tasks carry forward
to the next day automatically (under *More options*, switch it off per task, or set a timeline start).

**Where.** Any item can have a place, a room or a link: it shows as a pin chip on rows and cards, a pin on the bubble, and the
button beside it opens a map (or the link).

**Repeats.** Any task, event or habit can repeat (daily, weekly on chosen days, monthly by date or "third Tuesday", yearly,
every n). A repeat can end on a date or after a number of times, and a single day can be skipped and put back. Each
occurrence is ticked off in turn, and you're encouraged for consistency streaks.

**Reminders.** Cards and sound inside the app, and push notifications when it is closed (see *Notifications* above).
Events have as many reminders as you like before they start. Other items get separate reminders for the day and for the deadline.

**Quick add.** Type naturally ("Dentist friday 2:30pm #Health", "Yoga every mon/wed/fri 7am", "remind me to call mom at 5pm");
"Lunch with Sam at Panera" adds a place ("at Central Park", or in lower case when it ends in somewhere you go: "at downtown
clinic", "at the pharmacy"; "look at the budget" stays a title). What it understood shows as chips, each with a small x that takes
that one away (its words go back into the title); the larger x clears them all; *Keep as typed* leaves the title exactly as typed
while what was understood still applies. Otherwise the title is the item: "at 5pm remind me to pick up the kids" becomes *pick up the
kids* with a reminder for 5 pm today. A time with no day is for today (tomorrow, if that time has already gone by), shown as its own chip. People in your address book are tagged by
name without typing an @ ("Call Sarah about the order"): a capitalised first or full name, favourites first (a first name shared by
several people is only taken when exactly one of them is a favourite, or when the full name is typed); the name stays in the title.
`#` and `@` offer the groups and people that exist as you type (Tab takes the first). A day that owns something is never taken for
a date ("prepare Monday's lesson plan", "tomorrow's agenda"). Settings > App options > *Quick add understands* chooses how much it
does: *Automatically* (the default: applied as you type, with *Keep as typed*), *Suggest* (what it understood is shown as a dashed
suggestion and nothing is applied until you tap *Use*, so there is nothing to undo) or *Off* (no dates, people, groups or type words are
read, and no `#`/`@` suggestions appear: your words are kept exactly as typed).

**Pictures.** Any item can have a picture (the Picture box in its details, or the picture button in quick add): it fills the item's
bubble, tinted with the group's colour unless *Tint the picture with the group's color* is switched off, in which case the bubble's
thin outer ring still takes the colour. An item may have no title at all, so a photo can be the whole reminder, or just decorate the pond.

**Moving clusters.** In a *Gather by* view, drag a bubble slowly and its whole cluster follows on a rubber
band, nudging others aside. Flick it fast to snap it free, then drop it on another cluster to re-tag it
(group, due date, type or person).

**Soft priority.** Two sliders ("how much it matters", "how pressing it feels") with no numbers; on the Priority view you drag
a task around the plot to set both. With *Automatic urgency* on (the default), the urgency actually used is
the higher of your slider and what the deadline calls for; a small dot under the slider shows the value in use, and your own
setting is never changed.

**Popping.** The pop option in the Pond has three modes: *Fun* is a freeform, relaxing fidget for those who enjoy the satisfaction
and sensory experience. *Game* is a Simon-style memory challenge. Watch the color pattern, and pop the bubbles in order. *Delete*
mode is for easily removing multiple tasks in bulk. Popping a bubble deletes its task, so be careful. Fun and Game are limited to three
minutes at a time, with breaks that grow longer if you play too often.
(Settings: *Limit play time*). Play stats are kept on the device and shown in Overview.

**Sharing a group.** Open a group's menu (tap its flower) and choose *Share*. Invite someone you're connected with by name, or copy a
one-use invite link; each person *can edit* or *can view*. Everyone sees and changes the group's tasks (and the groups under it) and
can give a task to another member with *Assigned to* (they're told in the bell). A task or calendar event can also be shared on its own from its *Who* section, without sharing its group; assigning a person to an event invites them to that event. When sharing ends, the owner chooses whether the
others may keep a copy, and they choose whether to: the group is copied into their own space, or let go. Technically each shared
group is a workspace (`api/_lib/share.ts`, `/api/share`; tasks sync through the usual `/api/sync`). **Run `db/schema.sql` again** to
add the sharing tables and columns.

**Settings** Accessed under your user account menu (the title stays put while the options scroll): *Soundscape* (audio, volume,
drops, task sounds, pops, ambient chimes); *Look & Feel* (colour, menu spacing, and the Pond's bubble scaling, drifting and
bloomed tasks); *Views* (a folded list: uncheck the views you do not use and they leave the sidebar, though at least one stays, and drag the handles to put them in the order you like: the order is set here, not in the menu itself, so it is not shuffled by accident); *App options* (*Switching views resets filters*, *Automatic urgency*, *Limit play time*, tooltips,
*Push Notifications*); *Region* (date format, time format, time zone); demo data; and your data, account and connections.
Add your profile image and contact details.

See [docs/ROADMAP.md](docs/ROADMAP.md) for what is still ahead (first: reliable email and notifications, then collaboration, subtasks, attachments, calendar sync, themes…) and [docs/SHIPPED.md](docs/SHIPPED.md) for what has been built,
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the stack, the Swift
porting plan and next steps, and [db/schema.sql](db/schema.sql) for the Neon
schema.
