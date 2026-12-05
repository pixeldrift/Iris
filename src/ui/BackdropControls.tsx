import { useEffect, useRef, useState } from 'react'
import { orphans, slotFor, withClarity, withoutPhoto, withPhoto, withShared, type BackdropView } from '../core/backdrop'
import { useStore } from '../state/store'
import type { Backdrops } from '../state/types'
import { dropFull, fullUrl, keepFull } from '../sync/images'
import { backdropFrom } from './photo'

/**
 * The photo behind a view, chosen where it is seen (the Pond's button, the flat Spatial view's settings): pick or change it, how hazy it is, and
 * whether one photo is used for all the backgrounds. Taking a photo away also deletes it from storage (this device and the account).
 */
export function BackdropControls({ view, sliderProps }: { view: BackdropView; sliderProps?: object }) {
  const b = useStore((s) => s.settings.backdrops)
  const setSetting = useStore((s) => s.setSetting)
  const showToast = useStore((s) => s.showToast)
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const mine = slotFor(b, view)

  useEffect(() => {
    let live = true
    setPreview(null)
    if (mine.id) void fullUrl(mine.id).then((u) => live && setPreview(u))
    return () => {
      live = false
    }
  }, [mine.id])

  /** Save a change, and delete from storage whatever picture it left unused. */
  const apply = (change: (cur: Backdrops) => Backdrops) => {
    const before = useStore.getState().settings.backdrops
    const after = change(before)
    if (after === before) return
    setSetting('backdrops', after)
    for (const id of orphans(before, after)) void dropFull(id)
  }

  return (
    <div className="space-y-2.5 text-sm font-normal text-ink">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/60 text-[0.65rem] text-ink-faint" style={preview ? { backgroundImage: `url("${preview}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
          {!preview && (mine.id ? '…' : 'None')}
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => input.current?.click()} className="rounded-full border border-lilac-300 bg-white/60 px-3 py-1 text-sm font-medium text-lilac-700 transition hover:bg-white">
            {mine.id ? 'Change' : 'Choose a photo'}
          </button>
          {mine.id && (
            <button type="button" onClick={() => apply((cur) => withoutPhoto(cur, view))} className="rounded-full px-2.5 py-1 text-sm text-ink-soft transition hover:bg-white/70">
              Remove
            </button>
          )}
        </span>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          aria-label="Choose a background photo"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            void backdropFrom(f)
              .then(keepFull)
              .then((id) => apply((cur) => withPhoto(cur, view, id)), () => showToast('That picture could not be used.'))
          }}
        />
      </div>
      {mine.id && (
        <div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={mine.clarity}
            aria-label="How much of the photo shows through"
            onChange={(e) => apply((cur) => withClarity(cur, view, Number(e.target.value)))}
            {...sliderProps}
            className="soft relative z-10 w-full"
          />
          <div className="-mt-1 flex justify-between text-[0.68rem] text-ink-faint">
            <span>Hazy</span>
            <span>Clear</span>
          </div>
        </div>
      )}
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-1 py-1">
        <span>Use for all backgrounds</span>
        <input type="checkbox" checked={b.same} onChange={(e) => apply((cur) => withShared(cur, view, e.target.checked))} className="h-4 w-4 accent-[var(--color-lilac-500)]" />
      </label>
    </div>
  )
}
