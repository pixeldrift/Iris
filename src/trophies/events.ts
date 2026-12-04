// A way for any part of the app to say "this happened" without knowing about trophies (the engine listens). Kept apart from the engine so the
// store and the screens can use it without a circle of imports.

export type TrophyEvent = 'popMode' | 'look3d' | 'resetLevel' | 'quickPhrase' | 'reordered' | 'movedToGroup' | 'pondIdle'

let handler: ((e: TrophyEvent, arg?: string) => void) | null = null
export const onTrophyEvent = (fn: ((e: TrophyEvent, arg?: string) => void) | null) => {
  handler = fn
}
export const trophyEvent = (e: TrophyEvent, arg?: string) => handler?.(e, arg)
