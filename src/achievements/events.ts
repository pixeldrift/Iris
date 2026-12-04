// A way for any part of the app to say "this happened" without knowing about achievements (the engine listens). Kept apart from the engine so the
// store and the screens can use it without a circle of imports.

export type AchievementEvent = 'popMode' | 'look3d' | 'resetLevel' | 'quickPhrase' | 'reordered' | 'movedToGroup' | 'pondIdle'

let handler: ((e: AchievementEvent, arg?: string) => void) | null = null
export const onAchievementEvent = (fn: ((e: AchievementEvent, arg?: string) => void) | null) => {
  handler = fn
}
export const achievementEvent = (e: AchievementEvent, arg?: string) => handler?.(e, arg)
