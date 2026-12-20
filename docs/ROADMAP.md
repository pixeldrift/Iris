# Lilac roadmap: what is still ahead

What has been built is in [SHIPPED.md](SHIPPED.md); the README describes how each feature works.
(The earlier, longer roadmap, with the full design notes for the Map and Room views, is kept as `ROADMAP.old.md`.)

## 1. Notifications and email, rebuilt (the biggest gap; free services allowed)
**Decision:** stop trying to repair the once-a-minute pinger (cron-job.org calling `/api/remind`, which sweeps every person's reminders and keeps the free
Neon database awake around the clock until its monthly allowance runs out). Nothing should poll for reminders at all. Three parts, each on a free tier.
(Free-tier numbers below were read from the providers' pages in December 2026 and change; check them again before relying on one.)

**A. Deliver at the moment a reminder is due, scheduled when it is set (replaces the sweep).**
- When a task with a reminder or alert syncs, the server asks a scheduling service to call `/api/remind-one` at exactly that time (with the task id and the
  reminder's version). Editing or deleting the task cancels or replaces the scheduled call. When the call arrives it checks the signature, reads *that one*
  task, and sends. The database is awake only for real work: syncs and sends, never for "is anything due?".
- **Recommended: Upstash QStash.** Free plan: 1,000 messages a day, scheduled delivery with a delay or a not-before time, automatic retries, signed
  requests, and it can be added from Vercel's own dashboard. One message per reminder (retries count), so it is plenty for early users. Check the longest
  delay the free plan allows (a reminder further out than that is scheduled when it comes into range, by one small daily job). One warning from their billing
  page: adding a payment method moves the whole account to paid, so do not add one by accident.
- **Fallback if QStash's daily limit is ever the problem: a Cloudflare Worker with a cron trigger** (free, as often as every minute) that reads a small
  list of upcoming reminder times kept in Cloudflare's own free storage (KV or D1), so Neon is woken only when something is actually due. More parts to keep
  in step, so only if needed.
- Also considered and set aside: Vercel Cron (the free plan runs a job once a day), GitHub Actions cron (every five minutes at best, and it drifts).
- Reminders made while the app is open stay exact: the app times those itself, as today.

**B. Push notifications: keep Web Push, add a provider only for the native app.**
- Web Push with our own VAPID keys is free, has no per-message limit and is already built (`api/push.ts`, `web-push`). It works for the installed web app
  (including on iPhone once added to the Home Screen). Keep it; it is the sender behind part A.
- For the native iPhone app (see NATIVE.md) Apple's APNs is free through a developer account; for Android, Firebase Cloud Messaging is free. OneSignal wraps
  all of them (web, iOS, Android) and can schedule a send up to 30 days ahead, so it could replace parts A and B in one go. The catch: from September 2026
  its free plan caps mobile push at 1,000 monthly users (web push is unaffected), and reminder text passes through a third party. So: our own Web Push
  now; revisit OneSignal or direct APNs/FCM when the native app starts.
- Also built on the same path: push for invitations, assignments and shared-group news (today only reminders and some news go out).

**C. Email, free: Resend (transactional), with Brevo as the fallback.**
- **Resend free:** 100 emails a day and 3,000 a month, one verified domain, a simple API. Enough for sign-up codes, password resets, invitations and
  optional reminder emails at this size. **Brevo free:** 300 a day, a larger daily allowance (its free plan adds a "Sent with Brevo" badge to some mail).
- Two uses. (1) Neon Auth's *Custom SMTP* setting (Neon console, Settings, Better Auth) pointed at the provider, so confirmation codes and password resets
  stop depending on the shared, rate-limited sender; the app's code does not change. (2) Our own sends through the provider's API: invitations to people
  not on Lilac yet, and an optional "email me this reminder" channel for people without push, called from the same `/api/remind-one`.
- Needs a domain you own with SPF and DKIM records (one provider account can send for both Lilac and Bird Box, a sender address each). Respect the daily
  limits: queue sign-up mail first and drop the optional reminder mail when the day's allowance is nearly used.

**What this removes:** the reminder pinger, its heartbeat and watcher (`ALERT_WEBHOOK_URL` and `HEALTHCHECK_URL` can be retired once the new path is
live), and most of the reason the database stays awake. Failure alerts become the scheduler's own dashboard and a log line per send.

**Order of work:** (1) Neon usage check is no longer needed to decide anything, skip it. (2) Email first (Resend, custom SMTP, domain records): it is
set-up with no code. (3) `/api/remind-one`, QStash scheduling on sync, cancel and reschedule on edit, and a one-off catch-up for reminders already stored.
(4) Retire the sweep and the pinger. (5) Invitation and assignment push, then optional reminder email. (6) Native push when the native app starts.

**Fast updates between two open devices** are already about a second and cheap (one small read per second while another device is open, every 15 seconds
alone, 45 in the background; a tab left hidden for 10 minutes stops asking). A true forward push needs a held-open connection or a realtime service (Ably,
Pusher); revisit when polling costs more than that does. Web Push is not a substitute for it (iPhones show every push).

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
3. **The reminder sweep.** Retired by the plan in section 1: reminders are scheduled when they are set and delivered one at a time, so nothing reads the table every minute.
4. **Seeing it.** Turn on the database's slow-query view, log a one-line timing for each sync, and keep an eye on the usage page. Optimise what is measured.

## 1c. Keep what people earn and choose (audit of on-device-only data)

**Rule going forward: scores, stats and anything a person earned or chose must be kept in storage that survives, and ideally follow them to a new device.** New games and counters go into the saved data (`settings`, or a record that syncs), never a loose `localStorage` key.

What syncs to the account today: tasks, groups, people, and the background-photo choice (with its picture). Everything below stays on one browser, so clearing site data, a browser that evicts storage (Safari drops it for sites unused for a week unless installed), or a new phone loses it. The app does not yet ask the browser to keep its storage (`navigator.storage.persist()`) and has no "download my data" backup.

**Worth preserving (in rough priority order)**
1. **Achievements** (`lilac-trophies`: counters, when each was earned, the on/off switch). The biggest loss: people cannot earn these back. Sync as one record.
2. **Settings**, all of them (sound and volume, theme colour, sort order, quick-add mode, date and clock format, hidden and ordered views, category order, day end, notification switches, play limit). People expect these to follow them. (Already listed under "syncing settings" in section 4.)
3. **Game scores and stats**: the pop game's totals and best (`settings.popStats`) and the bubble shooter's best (`settings.bubbleBest`). These ride along with settings once settings sync; until then they are lost with the browser.
4. **Spatial layout** (`lilac-spatial-v5`): hand-placed clusters and the wall's curve and options. Work a person did by hand.
5. **Sidebar layout and the last view and filter** (inside `lilac-v1`), and the **guide's progress** (`lilac-guide`: tour done, tips seen), so a new device does not replay the tour.

**Nice to have**: list groups folded (`lilac-list-folded`), calendar weekends and day-plan switches, Garden tab and closed sections, collapsed boxes (`lilac-boxes`), sidebar width, address-book sort, timeline legend width, wall details switch, the break timer (`playGate`; syncing it would also stop a device swap from skipping a break).

**Deliberately per device (keep local)**: device id, the sync bookkeeping (`lilac-sync-v1`, `lilac-sync-edits`), queues of pictures waiting to upload or delete (`lilac-image-drops`, `lilac-unsharing`), "seen" markers (`lilac-connections-seen`, `lilac-welcomed`), text typed but not added (`lilac-kept:*`), and the full-size picture cache (IndexedDB `lilac-images`; the originals are in the account when signed in, so check that pictures added while signed out upload once the person signs in).

**Suggested order of work**: (a) ask the browser to keep storage and add a "download / restore my data" file (one JSON of everything above, which also covers people who never sign in); (b) one synced `prefs` record on the server (the backdrop `pref` already is one) carrying settings, achievements, game stats, guide progress and sidebar layout, last-write-wins per field; (c) spatial layout as its own record; (d) the nice-to-haves ride along.

## 2. Set-up and checks (not features)
- [ ] Run the newest parts of `db/schema.sql` in Neon (`images`, `feedback`, `workspace_invites.purpose`) and set the `GITHUB_FEEDBACK_*` / `FEEDBACK_WEBHOOK_URL` variables.
- [ ] Notifications and email (section 1): make a Resend account and verify a sending domain (SPF, DKIM); add Upstash QStash from Vercel's Integrations page.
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

## 3c. Visual fixes (from testers): done, see SHIPPED
3D Spatial parity and sharpness, titles readable over photos, the Timeline's names (the names column, on by default, resizable) and its bars (the whole bar
drags, hours at any zoom), the progress bar's hit area, and the cards and bubbles clean-up with fixed zones, shared chips and the same details in every
view (2D and 3D Spatial, Pond, Priority, Gravity, List, Progress, Calendar, Day schedule, Timeline) are all built. What is left is checking on real devices:
- Spatial 3D on an iPhone over 5G (the original screenshot): check circles round, titles sharp.
- Cards with every detail switched on, in every view, on a phone in portrait (the sample-sheet check).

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
