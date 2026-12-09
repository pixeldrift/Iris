# Lilac roadmap: what is still ahead

What has been built is in [SHIPPED.md](SHIPPED.md); the README describes how each feature works.
(The earlier, longer roadmap, with the full design notes for the Map and Room views, is kept as `ROADMAP.old.md`.)

## 1. Reliable email and notifications (the biggest gap; free options only for now)
Accounts and reminders both depend on things outside the app that are not set up well yet. The goal is to fix both without spending money, and in a
way the sister app (Bird Box) can share.

**Done so far:** a heartbeat for the sweep, a notice in the app when reminders are paused, a message to you after repeated failures or when the app
notices a stoppage, and an outside watcher (see the README, *Knowing when reminders stop*). **You still need to set `ALERT_WEBHOOK_URL` and
`HEALTHCHECK_URL` in Vercel and make the free check.**

**A. Find out why the reminder pinger keeps failing and being switched off.** Check three places before changing anything:
the pinger's run history (the status code and time of each call), the Vercel function log for `/api/remind`, and the Neon console's usage page.
The leading suspect is the free database's compute allowance: Neon's Free plan gives 100 compute-hours a month (about 400 hours of the smallest
compute) and the database sleeps after 5 idle minutes. A call every minute, plus every open app polling for changes, keeps it awake around the clock, so
the allowance runs out partway through the month; Neon then suspends compute until the month turns, `/api/remind` answers 500, and a pinger that
sees enough failures in a row disables the job. Other causes to rule out: a changed `CRON_SECRET` not yet redeployed (401), missing keys (503),
a sweep that takes longer than the pinger's time limit, Vercel's own usage limits or bot protection answering the pinger, and a database connection
dropped mid-sweep.

**B. Make email work (confirmation codes, password reset), free.** Neon Auth's shared sender is rate-limited and for trying things out. In the Neon
console (Settings, Better Auth) a *Custom SMTP provider* can be set. Free providers that fit this volume: Brevo (300 a day), Resend (3,000 a month,
100 a day; one verified domain), or, for development only, a Gmail address with an app password. For mail that lands in the inbox, send from a
domain you own with SPF and DKIM set up; one provider account can serve both apps with a sender address each. The app's code does not change: the
sign-up code and the forgot-password code are already built.

**C. Why the free database runs out, and the choices (no new accounts needed to decide).** The database's free allowance counts *awake time*, not
queries, and it only sleeps after 5 idle minutes. So the number of polls does not matter: any call at least every 5 minutes keeps it awake. What keeps
it awake all day and night is the reminder pinger (once a minute), plus any open app. 24 hours a day is about 730 awake hours a month; the free
allowance covers about 400. The options, simplest first:
1. **Change nothing yet and measure.** Check the Neon usage page: if the allowance is what ran out, the rest below is worth doing; if not, we have been
   guessing at the wrong cause. The new alerts (README, *Knowing when reminders stop*) now tell you when it happens.
2. **Let the pinger rest at night** (cron-job.org can run a job only between set hours). Fewer awake hours, at the cost of no server reminders
   overnight. Not enough alone to fit the allowance.
3. **Coarser reminders when the app is closed** (every 10 to 15 minutes instead of every minute): close to half the awake time. Reminders that come
   while the app is open stay exact, because the app times those itself.
4. **Exact-time reminders with no pinger**, using a scheduling service that calls the app at the moment a reminder is due, so the database is only
   woken then (for example Upstash QStash, which can be added from inside Vercel's own dashboard). One more service, so not until it is needed.
5. **The database's paid plan**, which bills by awake time (an always-on database costs a few tens of dollars a month at the smallest size). The
   fallback once there are users to justify it.
Cloudflare was an idea for (4); it is not needed.

**Fast updates between two open devices are already about a second, and cheap.** While another of your devices is open and visible, each one asks
once a second (one small read); alone, once every 15 seconds (45 seconds in the background). Edits go out 250 ms after a change when another device
is open. That stays as it is. What changed: a tab left in the background now stops asking after 10 minutes and syncs fully when it is looked at again, so a
forgotten tab no longer keeps the database awake all day.

A true forward push needs something that holds a connection open for each person. A Vercel function can do it, but each open connection uses the
function's allowance for the whole time it is open, which the free plan covers for only a handful of people; the other route is a realtime service
(Ably, Pusher), which is one more account. Revisit when there are enough users that polling costs more than that does. Web Push is not a substitute:
iPhones refuse silent pushes, so every one would have to show a notification.

## 1b. Spending the database's effort wisely (before there are real users)
The app already avoids most waste (it asks "has anything changed?" with one cheap read, sends only what changed, and keeps pictures out of
the synced items), but the shape of the work grows with users in four places:
1. **Polling.** Every open app asks the database every 15 seconds (1 second while two devices are open), and each ask is two or three queries
   including a presence write. A thousand people at once would be about 200 queries a second, nearly all of them "nothing new". Done: a tab in the
   background stops after 10 minutes. Next: share one poll across several tabs of the same browser, and write presence at most every 30 seconds.
   Later, when it matters: stop polling by having the server publish "something changed in workspace X" to a realtime service that open apps listen to
   (see the note on forward push above).
2. **Writes per request.** A sync with N edits does N separate inserts, and every request first makes sure the person's home workspace exists. Fix: one
   statement for all the edits (numbering them in one step), create the home workspace only at sign-up, and write presence at most every 30 seconds.
3. **The reminder sweep.** Every minute it reads every subscribed person's reminder-bearing tasks. Done: only tasks that have a reminder or alert are
   read, and housekeeping runs hourly. Next: a small table of upcoming reminder times kept up to date when tasks sync, so a sweep reads only what is due, and
   the Worker can skip waking the database when nothing is.
4. **Seeing it.** Turn on the database's slow-query view, log a one-line timing for each sync, and keep an eye on the usage page. Optimise what is measured.

## 2. Set-up and checks (not features)
- [ ] Run the newest parts of `db/schema.sql` in Neon (`images`, `feedback`) and set the `GITHUB_FEEDBACK_*` / `FEEDBACK_WEBHOOK_URL` variables.
- [ ] Check on real devices: sync across devices after closing a tab straight after an edit; Space on a phone (motion tracking, *Reset level*,
  *Clean up* in portrait); sharing between two real accounts; push for shared-group news; the calendar's touch behaviour.
- [ ] Renew the GitHub token used for *Bugs and features* when it expires (reports are still kept in the database).

## 3. Next features, in order
1. **Collaboration, the rest.** *Assigned to me* filter and an avatar on assigned tasks; Web Push for invitations and assignments; *added by* /
   *completed by* and a recent-activity line; conflict handling for two people editing one task (server-assigned versions, then field-level merge);
   comments and @mentions; presence; a link several people can use.
2. **The Garden, next.** The first version is built (see [ACHIEVEMENTS.md](ACHIEVEMENTS.md)). Next: keep achievements in the account so they follow someone between devices; its own chime; a way to look back (a gentle weekly summary); level names if they turn out to be wanted.
3. **Subtasks and "starts after" (idea).** A task's *steps* are its subtasks: today's checklist, with optional dates and people and a way to promote a
   step to a task. In List a twirl opens them; in the Timeline a parent with dated steps draws as a bar with sub-bars, and one optional "starts after"
   field draws an arrow and warns of a clash (it never blocks). Other views stay flat.
4. **Space, what is left.** Semantic zoom, a mini-map, tree connectors by default and the lenses (by person, by stage, by time); in 3D, Android WebXR
   anchoring and, later, the native ARKit version with saved world maps (`docs/SPATIAL.md`).
5. **Attachments and dropping things onto the pond.** Pictures are done; next are other file types, dropping an image, text, link or file onto the
   water to make an item, and pictures for people (your avatar, a photo per address-book entry).
6. **Overview goals** ("2 L every day for 7 days"), weekly summaries, comparing periods, sharing a streak.
7. **Calendar sync** (CalDAV, Google Calendar API, Microsoft Graph): two-way, with sync tokens and a per-event link, choose which calendars land in
   which groups. Needs the server side first, and never runs in the browser.
8. **Themes** (koi pond, sunny sky, space, deep ocean, autumn, snow globe…): each swaps the background, bubble material, ambient sound and
   particles, and nothing else; a `Theme` object of CSS variables, a cheap particle layer and an audio recipe.
9. **The native iPhone app.** Plan and hooks to build first (on-phone reminders, a Capacitor shell before any full port): see [NATIVE.md](NATIVE.md). Later, the SwiftUI port: Port `src/core` first, then the views. It can simply do properly what the web version works around:
   the keyboard's form-field strip, haptics, background reminders (APNs), the system share sheet, ARKit.

11. **Achievements get their own moment (idea; the list is being revised first).** The list will be revised and each achievement given an inspirational
   quote (today each has a short line, `line`, shown on its card once earned). A new achievement should not use the plain toast:
   - **A bubble floats up.** The achievement's little flower, inside a bubble, rises from the bottom of the screen, while the notice itself ("Achievement
     earned: …") stays at the bottom until dismissed.
   - **Tapping either one** goes to the Garden and opens that achievement's card, with some fanfare (glitter or similar), and then the **quote is revealed
     on the card as a small reward**. Earned cards show the quote the same way afterwards.
   - Keep in mind: several at once (queue the bubbles, one notice); the "you already have N from what you have done so far" message on first run stays a
     plain message; achievements switched off in Settings show nothing; reduced-motion gets no glitter. Sound is part of the Garden's own chime item.

10. **"What should I do next?" (idea, not started: talk to users first).** One click gives one suggestion with a short reason ("Due tomorrow and quick"), and
   *Not this one* offers the next best. Plain, testable scoring, not a black box.
   - **Size on a task: built** (`src/core/size.ts`; the Size row in the task's Priority box and in the bulk editor; it syncs with the task; nothing uses it yet). One optional field with four steps: Quick (minutes), Small (under an hour), Medium (a few hours), Big (days or more). Steps rather
     than minutes, because people judge "sweep the back steps" against "build a deck for the back door" easily and a minutes box invites false precision;
     real minutes can come later. Untouched tasks count as Small, so nobody has to fill it in. A Big task is suggested as a first step, not as itself.
   - **What the score uses.** Rises with overdue or soon due, importance and urgency. Fades for far-off dates, done or snoozed. Fits the time free before the
     next thing on the calendar (Quick and Small win when it is short; a Big task's first step can surface when the afternoon is free). Prefers a different
     group from the last thing finished. With a big backlog it leans to quick wins.
   - **Whose tasks.** Everything of the person's own plus tasks assigned to them, in shared groups too.
   - **Where it lives:** undecided (top bar, a floating button and the Pond were the ideas).
   - **Also:** gets a step in the welcome tour and a tip, and works on the demo data.

## 3b. Task size: next steps after Gravity
- **List view:** sort by size and drag-to-set-size are done (see SHIPPED).
- **One multi-select everywhere:** a Select button in the same place in every view, tap to toggle, a lasso on the canvas views, a bottom action bar, and dragging one selected item carries the rest. Gravity has none yet.
- **Sorting to consider:** let Pond and Priority bubble sizes optionally reflect task size.
- **Kanban/Progress:** consider a similar strata paradigm (layers that blend, instead of hard columns).
- **The one drag rule:** a grip on every draggable thing and a non-drag route to every drag.

## 3c. Visual fixes (from testers; first pass done, see SHIPPED)
- **3D Spatial parity:** the 3D wall looks different from flat Spatial and Pond cards, and some elements are distorted (check circles are not round, text and edges blur). It should look the same as the flat card, only in perspective. (Seen on an iPhone, 5G screenshot: stretched check circles, soft blurred titles.)
- **Title legibility over photos:** task titles are hard to read on photo backgrounds in one view (3D Spatial?) and maybe others. Check every view that shows a photo behind or inside bubbles and cards (Pond and flat Spatial backdrops, photo bubbles and cards); likely a soft backing or text shadow, and a contrast check on the tinted photo.
- **Timeline on desktop shows no task names, only the grab arrow:** the bars are too narrow for a title, and the interaction (move by dragging the bar, resize by its two ends, tap to open) is tricky: the ends and the middle compete for small targets, and the count and plus need room too. Rethink it before patching: for example the name beside or above the bar instead of inside it, wider rows, a clear move handle apart from the resize ends, and the same card details as the other views at a size that fits.

## 3d. Cards and bubbles: clean up and make them consistent (next big visual job)
We kept adding details (count, bell, repeat, pin, person, groups, date, photo, bar) and the items are now cluttered and differ from view to view. Plan: a fixed set of invisible **zones**, like an old LCD watch, each piece of information having one home, the same in every view; when there is not enough room the least important pieces are dropped, never squeezed or overlapped.
- **Always there:** the type icon (top centre, a little bigger than the status marks, never replaced by anything), the title, the check circle.
- **Pieces to place:** reminder bell, location pin, repeat (with its streak), count (and its + button), day pill, person pill, group dots, progress bar. Also: the photo (thumbnail or backdrop), time of day, a deadline apart from the planned day, a call / email / message button, the checklist count (now the same as the count), notes marker, several photos, the shared-group assignee, late emphasis, size (Gravity).
- **To decide:** which zone each piece gets (per shape: bubble, row, card), the order in which pieces are dropped as space shrinks, and one shared rule for what each view shows. Draw the zone map first, then build one shared layout that Pond, Priority, Gravity, List, Progress and both Spatial modes all use.
- Sample sheet of every view with all details switched on: the check for this work (see the screenshots from the last session; rebuild by seeding a rich item).
- **The progress bar as a control is effectively useless:** to avoid accidents we made the slide so hard to start (a tiny strip, a first move exactly along the bar, a hold on touch) that nobody can use it. Rethink it: a clear, easy but still deliberate gesture (a larger grab zone with a visible handle on hover or press, perhaps a handle that appears on the bar after a first tap), tested by people, on bubbles especially. **Partly done:** the strip is now a fingertip tall (bubbles included), the row swipe no longer competes with a slide, and a resting finger makes the bar swell and show its percent. Still to try: a visible handle, and a real-phone check.

## 4. Smaller things worth doing
- Connections: email invitations to people not on Lilac yet (needs working email), phone matching (needs SMS), photos, push for new requests.
- Accounts: passkeys or social sign-in; syncing settings; shared rate limiting.
- Reminders: APNs for the native app; Web Push for sharing news and assignments.
- Repeats: "after completion" repeats; RRULE import and export for calendar sync.
- Locations: remembering places you use; travel time.
- Quick add: more phrasings, other languages, the same parser for the title field in the details panel.
- Sound: every effect distinct, and an ambient bed of layered, mixable sounds (a brook, wind, chimes, crickets, frogs).
- Folder identity: petal fill (fill a number of a flower's petals to show progress or priority); folder-specific bubble icons.
- Dates: a custom date picker with times; natural-language dates ("next Thursday").

- **To think about: what does a lone person mark mean?** When a card or bubble shows only the person's mark (their name collapsed to save room), does it say the task is *shared* (other people can see it) or just *tagged with* a person whose name there was no room for? Decide whether those two need different looks.
