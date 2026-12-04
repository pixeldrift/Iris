# Future notes: reliable reminders and the native app

*Notes for later, not built. Written when on-time reminders were judged the feature people must be able to trust.*

## The problem
A reminder that comes from the server depends on the server, the database and the pinger all working at that moment, and on the free
database's awake-time allowance. The web cannot do better: browsers have no scheduled local notifications, so a reminder for a closed app must be pushed.
A native app can schedule the reminder **on the phone itself** (iOS local notifications): it fires on time, offline, with no server and no database hours.

Two limits to design around on iPhone: only **64** scheduled notifications are kept per app (so schedule the 64 soonest, and refresh the list on every
open and every sync), and reminders caused by *other people or devices* (an assigned task, a change elsewhere) still need a push from the server (APNs).
The server sweep then becomes a **backup**, which can run every 10 to 15 minutes instead of every minute.

## Wrapper first, port later
| | Wrapper around the web app (Capacitor) | Full Swift port |
|---|---|---|
| On-phone reminders | yes (its local-notifications plugin) | yes |
| Keeps the whole current UI | yes | no: every view is rewritten (Pond, Space, Calendar…) |
| Time to a first native build | weeks | many months |
| Android | comes with it (exact alarms, FCM) | a separate project |
| Native feel, widgets, Live Activities | limited at first | best |
| Code to maintain | one codebase | two |

Plan: (1) a Capacitor shell, mainly for reliable local reminders and APNs push, shipped with enough native behaviour (notifications, haptics, share) to be
more than a web page in a frame, since App Review can reject that; (2) only if the product proves out, SwiftUI for the screens that gain most (widgets, a
today view) or the full port already outlined in `ARCHITECTURE.md`. Costs: Apple's developer program ($99 a year, needed even for TestFlight) and a Mac with
Xcode for iPhone builds; free on-device builds expire after 7 days.

## Hooks to build now (no change in behaviour)
1. **One reminder plan in the core.** A pure function from tasks, the time, a time zone and a limit to the next alarms (`id`, `fireAt`, title, body,
   task id). The web app, the server sweep and a native scheduler all use it; a Swift port is checked against shared test fixtures. Most of it exists
   already in `src/core/reminders.ts` (`remindersDue`, `dueAlerts`, `eventStartsFor`).
2. **A platform layer** (`src/platform/`): one interface for notifications (schedule, cancel, permission, tap), push registration, haptics and share. Today
   it wraps the existing web code; a native adapter is chosen at runtime.
3. **Reconcile, do not fire and forget.** After every change or sync, compare the next 64 alarms with what is scheduled and fix the difference. Safe to repeat.
4. **Server.** Record the kind of push address per device (web, Apple, Google) in `push_subscriptions`; add a native sender to the existing `Sender`
   interface; make the API address configurable (a wrapped app is not served from the site's own address); and make sign-in work with a token kept on the
   device, not only a browser cookie (the auth proxy exists for first-party cookies on the web).
5. **Tests as the contract.** Make the reminder rule tests data-driven so they are the spec for any port.

First slice when started: the pure "next alarms" function and the notification interface, wired so the web app behaves exactly as before. Second slice:
the server and sign-in changes above.
