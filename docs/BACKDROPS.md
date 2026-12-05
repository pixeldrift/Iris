# Photos behind the Pond and Spatial

**Built.** A soft photo behind the Pond and the flat (2D) Spatial view. Off until someone chooses one. The 3D Spatial view has its own background (virtual, camera or a 360° photo) and is not part of this.

## How it looks

- The photo is **blurred and muted, with the app's lilac wash over it**, the same idea as the tinted task photos, so it reads as a colour field and the bubbles and words stay easy to read (`src/ui/Backdrop.tsx`, `backdropLook` in `src/core/backdrop.ts`).
- **Hazy to Clear** slider per photo (default fairly hazy). Hazy: heavy blur and a thick veil, just a hint of colour and shape. Clear: little blur, thin veil, still tinted. In Spatial's settings, holding the slider fades the rest of the popover so the view behind can be watched.
- **It does not travel with the canvas.** The canvas is infinite, so the photo would have edges. Instead it stays put behind the bubbles or boxes and drifts a little as the view is moved (about 6% of the movement, easing to a limit, drawn 8% oversize so no edge ever shows), and scales a hair with zoom (`parallax`). One GPU transform, so panning stays as smooth as before. In the Pond it is moved in the same place as the world (`applyView`), not through React.
- In flat Spatial the faint grid is drawn over the photo.

## Choosing

Where the photo is seen, not in the main settings. The Pond has a **Background photo** button (bottom right, beside Pop mode; hidden while playing) that opens a small popover. Flat Spatial has it at the top of its settings popover (the gear). Both use `BackdropControls`: preview, Choose / Change / Remove, the Hazy-to-Clear slider, and one checkbox, **Use for all backgrounds** (on by default).

On: one photo for every view. Off: one each, both starting from the shared photo; ticking it again picks this view's photo if it has one, else the other's. `settings.backdrops` = `{ same, all, pond, spatial }`, each `{ id, clarity }`. The transitions are plain functions in `src/core/backdrop.ts` (`withPhoto`, `withoutPhoto`, `withShared`, `orphans`).

## Where the picture lives

Like a task's sharp picture (`src/sync/images.ts`): resized to at most 1600 px and saved as a JPEG (`backdropFrom` in `src/ui/photo.ts`), kept in this browser (IndexedDB) and **uploaded once** to the person's own space in the account (the sync's upload step treats a backdrop id as the person's own). It is never part of the regular sync of tasks, groups and people, and nothing about it is sent again.

**Known limit:** the *choice* (which picture, how hazy) is a setting, and settings stay on the device, so a second device does not know which picture to show until the same one is chosen there. The upload makes the picture safe and fetchable by id; a small synced-preferences store would make the choice follow the person (not built; it would also carry other settings).

**Removing a photo deletes it from storage.** Whenever a change leaves a picture unused (Remove, Change, or unticking "all" in a way that drops one), `dropFull` deletes it from this browser and asks the account to delete it (`DELETE /api/image?ws=me&id=…`, only ever the person's own space). A failed delete is queued in `localStorage` (`lilac-image-drops`) and retried on the next sync tick; 400/403/404 count as done.

## Tests

`src/core/backdrop.test.ts` (which photo a view gets, haziness, the drift limit), `e2e/backdrop.spec.ts` (none by default, choosing from the Pond, removing deletes the stored picture, changing deletes the old one, one each), `api/_lib/images.test.ts` (server delete).
