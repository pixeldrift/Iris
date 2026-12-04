import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** What the tour and the tips remember on this device: whether the tour was seen, whether tips are on, which were shown, and the day of the last one. */
interface GuideState {
  tourDone: boolean
  tipsOn: boolean
  seen: string[]
  lastTip: string
  /** The tour is being shown, and the step it is at. Not kept. */
  running: boolean
  step: number
  /** The welcome (sample data) is on screen: the tour waits for it. Not kept. */
  welcomeOpen: boolean
  setWelcomeOpen: (open: boolean) => void
  start: () => void
  go: (step: number) => void
  end: () => void
  setTipsOn: (on: boolean) => void
  tipShown: (id: string, day: string) => void
  resetTips: () => void
}

export const useGuide = create<GuideState>()(
  persist(
    (set) => ({
      tourDone: false,
      tipsOn: true,
      seen: [],
      lastTip: '',
      running: false,
      step: 0,
      welcomeOpen: false,
      setWelcomeOpen: (welcomeOpen) => set(welcomeOpen ? { welcomeOpen, running: false } : { welcomeOpen }),
      start: () => set({ running: true, step: 0 }),
      go: (step) => set({ step }),
      end: () => set({ running: false, tourDone: true }),
      setTipsOn: (tipsOn) => set({ tipsOn }),
      tipShown: (id, day) => set((s) => ({ seen: s.seen.includes(id) ? s.seen : [...s.seen, id], lastTip: day })),
      resetTips: () => set({ seen: [], lastTip: '' }),
    }),
    {
      name: 'lilac-guide',
      version: 1,
      partialize: (s) => ({ tourDone: s.tourDone, tipsOn: s.tipsOn, seen: s.seen, lastTip: s.lastTip }),
    },
  ),
)
