import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { emptyCounters, withDefaults, type Counters } from '../core/trophies'

/** What the Garden remembers on this device: whether it is on, how things have been used, and when each trophy was earned. */
interface TrophyState {
  /** The trophies and points are on (a switch in settings). */
  on: boolean
  counters: Counters
  /** Trophy id -> when it was earned (ms). */
  earned: Record<string, number>
  /** The trophy whose card is open (only one at a time). Not kept. */
  open: string | null
  setOn: (on: boolean) => void
  setOpen: (id: string | null) => void
  save: (counters: Counters, earned: Record<string, number>) => void
}

export const useTrophies = create<TrophyState>()(
  persist(
    (set) => ({
      on: true,
      counters: emptyCounters(),
      earned: {},
      open: null,
      setOn: (on) => set({ on }),
      setOpen: (open) => set({ open }),
      save: (counters, earned) => set({ counters, earned }),
    }),
    {
      name: 'lilac-trophies',
      version: 1,
      partialize: (s) => ({ on: s.on, counters: s.counters, earned: s.earned }),
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<TrophyState>
        return { ...current, on: s.on ?? true, counters: withDefaults(s.counters), earned: s.earned ?? {} }
      },
    },
  ),
)
