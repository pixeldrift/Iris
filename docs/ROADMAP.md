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

**C. Stop polling the database every minute.**
1. Replace the free pinger with a **Cloudflare Worker cron trigger** (free, every minute, does not switch itself off, logs its failures, can
   retry), and add a health check and a record of each sweep's result so a failure is visible.
2. Make the sweep cheap, and skip it when nothing is due: keep each person's *next reminder time* in a small summary updated when they sync, and let the
   Worker hold the list of upcoming times so the database is only woken when a reminder is actually due.
3. If the free allowance is still too tight, the database's paid plan is the fallback; by then there will be users to justify it.

## 1b. Spending the database's effort wisely (before there are real users)
The app already avoids most waste (it asks "has anything changed?" with one cheap read, sends only what changed, and keeps pictures out of
the synced items), but the shape of the work grows with users in four places:
1. **Polling.** Every open app asks the database every 15 seconds (1 second while two devices are open), and each ask is two or three queries
   including a presence write. A thousand people at once would be about 200 queries a second, nearly all of them "nothing new". Fix: stop polling;
   have the server publish "something changed in workspace X" to a free realtime service (Ably, Pusher or similar) that the open apps listen to, and
   fall back to slow polling only when that connection is down. Until then: back off to a minute or more after a few quiet checks, stop when
   the app has been hidden a while, and share one poll across several tabs.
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
2. **Subtasks and "starts after" (idea).** A task's *steps* are its subtasks: today's checklist, with optional dates and people and a way to promote a
   step to a task. In List a twirl opens them; in the Timeline a parent with dated steps draws as a bar with sub-bars, and one optional "starts after"
   field draws an arrow and warns of a clash (it never blocks). Other views stay flat.
3. **Space, what is left.** Semantic zoom, a mini-map, tree connectors by default and the lenses (by person, by stage, by time); in 3D, Android WebXR
   anchoring and, later, the native ARKit version with saved world maps (`docs/SPATIAL.md`).
4. **Attachments and dropping things onto the pond.** Pictures are done; next are other file types, dropping an image, text, link or file onto the
   water to make an item, and pictures for people (your avatar, a photo per address-book entry).
5. **Overview goals** ("2 L every day for 7 days"), weekly summaries, comparing periods, sharing a streak.
6. **Calendar sync** (CalDAV, Google Calendar API, Microsoft Graph): two-way, with sync tokens and a per-event link, choose which calendars land in
   which groups. Needs the server side first, and never runs in the browser.
7. **Themes** (koi pond, sunny sky, space, deep ocean, autumn, snow globe…): each swaps the background, bubble material, ambient sound and
   particles, and nothing else; a `Theme` object of CSS variables, a cheap particle layer and an audio recipe.
8. **The native iPhone app (SwiftUI).** Port `src/core` first, then the views. It can simply do properly what the web version works around:
   the keyboard's form-field strip, haptics, background reminders (APNs), the system share sheet, ARKit.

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
