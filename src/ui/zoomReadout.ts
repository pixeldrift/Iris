import { create } from 'zustand'

/** The Pond moves its view without going through React (every frame of a pinch), so the percent it shows lives here, and only the little readout re-renders. */
export const useZoomReadout = create<{ pct: number }>(() => ({ pct: 100 }))
export const setZoomReadout = (pct: number) => {
  if (useZoomReadout.getState().pct !== pct) useZoomReadout.setState({ pct })
}
