# Collaboration: how the groundwork is laid

Goal: several people contributing to the same tasks and groups, or a whole shared workspace, without redoing the
data model later. What exists now, and what each next step needs.

## What exists

- **Workspaces.** `workspaces` + `workspace_members(role)` in `db/schema.sql`. Every person gets a personal workspace
  (id = user id). An entity (`entities` row) belongs to a workspace; tasks and groups carry an optional
  `workspaceId` (absent = personal), so one pond can mix personal and shared things.
- **Individual task and event sharing.** A task or calendar event can be the root of its own workspace (`workspaces.root_task_id`) and be invited to without sharing its containing group. Its `workspaceId` follows the same sync and permission rules as a shared group.
- **Sync across workspaces.** `POST /api/sync` returns changes from every workspace the caller belongs to, with a
  server cursor per workspace; the client remembers them (`SyncMemory.cursors`) and knows which workspace each
  non-personal entity lives in (so a deletion is sent to the right place).
- **Permissions on write.** Owner and editor can write, viewer cannot, non-members cannot (`rejected` in the reply).
- **Attribution.** Each row records `updated_by` and a `rev` counter; the sync reply includes both.
- **Presence.** `devices` checks in while the app is visible; collaborators' open devices count as peers, which already
  switches sync to the fast 2 s pace so edits from other people also land live.

## What each next step needs

1. **Create / share a workspace.** Endpoints to create a workspace, list members, change roles; UI under the account
   menu ("Shared with ..."). Moving a group (and its tasks) into a workspace = rewriting `workspaceId` on those entities.
2. **Invitations.** `workspace_invites(token, workspace_id, role, expires_at)`; join by link (needs the signed-in
   user's id from the Neon Auth token, which the API already has) and, later, email invites.
3. **People vs users.** Today a `person` is an address-book entry. A collaborator is a *user*; link them
   (`person.userId`) so tagging @Sam can also mean "assigned to Sam".
4. **Seeing who did what.** Show `updated_by` (name/avatar) on tasks and a small "edited by" line; live presence
   avatars on the pond (the `devices` table, plus a display name).
5. **Better conflict handling.** Last-write-wins by the writer's clock is fine for one person's devices but loses
   edits when two people change the same task. Next: server-assigned versions (use `rev`: a write names the `rev` it
   was based on, and a stale write gets the current row back to merge), then field-level merge for the common
   fields (title, notes, status, dates, tags), and list items merged by id.
6. **Server-side guard rails.** Per-workspace size limits, rate limits, audit trail of deletions (the tombstones are
   already kept), and a way to export a workspace.
7. **Notifications.** Assigned-to-you and mention reminders through the Web Push that is now built (`api/remind.ts` would also look at assigned tasks).
8. **Real push for liveness** (optional): replace the 2 s fast poll with server-sent events or a realtime service
   when many people share one workspace.

## When someone is removed

What is guaranteed, and what is only quick:

- **Cut off at once, on the server.** Every read and write is checked against the workspace's member list. The moment someone is removed (without a copy), their requests no longer list the group, no longer return what was added since, and any write they try there is refused. Tested in `api/_lib/share.test.ts` ("a person removed without a copy can neither read nor write...").
- **Their device lets go within one check.** Each device asks "anything new?" every 15 s (every second when another device is open) and the answer lists the groups it is in; a group it holds data for that is missing from the list is cleared from the device at once (`poll` in `src/sync/engine.ts`). So a removed person's open app loses the group within about 15 s.
- **What cannot be guaranteed:** a device that is offline keeps its last copy until it next connects (then it is cleared at the first check). Anything that was already seen or copied by hand before the removal is of course still theirs.
- **Possible tightening, not built:** a server nudge to open devices on removal so the 15 s becomes about 1 s.
- **A real bug, found through a flaky browser test, and fixed.** In `e2e/sharing.spec.ts` the other person's page sometimes still showed a group after they were removed or the owner stopped sharing, and never cleared. It was not timing: when the device learned the group was no longer shared with it, the routine that tidies workspaces (`alignFolderWorkspaces` / `alignTaskWorkspaces`, which brings a group dragged out of a shared one back to its owner's own space) ran first and turned the group and its tasks into the person's *own* items, so the sync's "no longer shared, clear it" step had nothing to find and the removed person kept a copy. Now an item in a workspace the person is not in any more is left marked as that workspace's, and the sync takes it off the device. A unit test (`src/sync/share.test.ts`) reproduces the old behaviour and passes now. Devices that were already affected before the fix may still hold such copies as their own items; there is no safe way to tell them apart after the fact.

## Design rules to keep

- The client stays local-first: every change applies locally first and syncs after.
- Entities remain plain JSON documents in one table so new fields never need a migration.
- Permissions are enforced on the server in `api/_lib/sync.ts`; the client only hides what you cannot do.
