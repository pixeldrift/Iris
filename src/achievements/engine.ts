import * as sound from '../audio/engine'
import { today } from '../core/dates'
import { backfill, evaluate, noteOpen, observe, ownOnly, ACHIEVEMENT_BY_ID, withBests, type Counters, type Snapshot, type Watched } from '../core/achievements'
import { useStore } from '../state/store'
import { useAchievements } from '../state/achievements'
import { onAchievementEvent, type AchievementEvent } from './events'

const FLUSH_MS = 350
const AWAY_MS = 10 * 60_000
const IDLE_MS = 5 * 60_000

const watched = (): Watched => {
  const s = useStore.getState()
  const me = s.people.find((p) => p.isMe)
  return { tasks: s.tasks, folders: s.folders, people: s.people, popGames: s.settings.popStats.games, me: me?.id.startsWith('me-') ? me.id.slice(3) : undefined }
}

/** Work out what has just been earned, keep it, and say so (one quiet toast; never a dialog). */
function settle(c0: Counters, quiet = false, said?: (n: number) => string) {
  const ts = useAchievements.getState()
  const now = Date.now()
  const w = ownOnly(watched())
  const counters = withBests(c0, today())
  const snap: Snapshot = { tasks: w.tasks, folders: w.folders, people: w.people, counters, today: today(), now }
  const results = evaluate(snap)
  const earned = { ...ts.earned }
  const fresh: string[] = []
  for (const [id, r] of results) {
    if (r.done && !earned[id]) {
      earned[id] = now
      fresh.push(id)
    }
  }
  ts.save(counters, earned)
  if (!fresh.length || quiet) return
  const first = ACHIEVEMENT_BY_ID.get(fresh[0])!
  sound.plink()
  const see = { label: 'See', run: () => { useStore.getState().setView('overview'); useAchievements.getState().setOpen(fresh[0]) } }
  // (a secret is announced as one: its name is part of the surprise until its card is opened)
  announce(said && fresh.length > 1 ? said(fresh.length) : fresh.length > 1 ? `You earned ${fresh.length} achievements.` : first.secret ? 'A secret achievement! Tap to see.' : `Achievement: ${first.name}`, see)
}

/** Say it once nothing else is being said: an achievement never takes the place of a message with an Undo on it. */
function announce(text: string, action: { label: string; run: () => void }, tries = 0) {
  if (useStore.getState().toast && tries < 20) {
    window.setTimeout(() => announce(text, action, tries + 1), 400)
    return
  }
  useStore.getState().showToast(text, action)
}

/** Start noticing: changes to the tasks, groups and people, the views opened, and the odd moment. Returns what stops it. */
export function startAchievements(): () => void {
  let prev = watched()
  let timer = 0
  let firstAt = 0
  let lastActive = Date.now()
  let hiddenAt = 0

  const live = () => useAchievements.getState().on
  const opened = noteOpen(useAchievements.getState().counters, Date.now())
  if (live()) settle(opened, true)
  /** Once, count what was done before achievements came to this device (tried again later if their things have not arrived yet). */
  const catchUp = () => {
    const c = useAchievements.getState().counters
    if (!live() || c.backfilled) return
    const filled = backfill(watched(), c)
    if (filled) settle(filled, false, (n) => `You already have ${n} achievement${n === 1 ? '' : 's'} from what you have done so far.`)
  }
  catchUp()

  const flush = () => {
    timer = 0
    if (!live()) {
      prev = watched()
      return
    }
    const next = watched()
    if (!useAchievements.getState().counters.backfilled) {
      catchUp()
      prev = next
      return
    }
    settle(observe(prev, next, useAchievements.getState().counters, firstAt))
    prev = next
  }
  const unsub = useStore.subscribe((s, p) => {
    lastActive = Date.now()
    if (s.tasks !== p.tasks || s.folders !== p.folders || s.people !== p.people || s.settings.popStats !== p.settings.popStats) {
      if (!timer) {
        firstAt = Date.now()
        timer = window.setTimeout(flush, FLUSH_MS)
      }
    }
    if (live() && s.view !== p.view) {
      const c = useAchievements.getState().counters
      if (!c.viewsOpened.includes(s.view)) settle({ ...c, viewsOpened: [...c.viewsOpened, s.view] })
    }
    if (live() && s.selectedId && s.selectedId !== p.selectedId) {
      const c = useAchievements.getState().counters
      if (!c.viewsWithTask.includes(s.view)) settle({ ...c, viewsWithTask: [...c.viewsWithTask, s.view] })
    }
  })
  // the first view is opened too
  if (live()) {
    const c = useAchievements.getState().counters
    const v = useStore.getState().view
    if (!c.viewsOpened.includes(v)) settle({ ...c, viewsOpened: [...c.viewsOpened, v] }, true)
  }

  onAchievementEvent((e: AchievementEvent, arg?: string) => {
    if (!live()) return
    const c = useAchievements.getState().counters
    if (e === 'popMode') {
      if (arg && ['fun', 'game', 'delete'].includes(arg) && !c.popModes.includes(arg)) settle({ ...c, popModes: [...c.popModes, arg] })
    } else if (e === 'look3d') settle({ ...c, look3d: true })
    else if (e === 'resetLevel') settle({ ...c, resetLevel: true })
    else if (e === 'quickPhrase') settle({ ...c, quickPhrase: true })
    else if (e === 'reordered') settle({ ...c, reordered: true })
    else if (e === 'movedToGroup') settle({ ...c, movedToGroup: true })
    else if (e === 'pondIdle') settle({ ...c, stillWater: true })
  })

  // coming back to the app after a while counts as opening it again
  const vis = () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now()
    else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS && live()) {
      hiddenAt = 0
      settle(noteOpen(useAchievements.getState().counters, Date.now()))
    }
  }
  document.addEventListener('visibilitychange', vis)
  // the Pond left open and untouched
  const touch = () => (lastActive = Date.now())
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, touch, { passive: true })
  const idle = window.setInterval(() => {
    if (live() && document.visibilityState === 'visible' && useStore.getState().view === 'pond' && Date.now() - lastActive >= IDLE_MS && !useAchievements.getState().counters.stillWater) {
      lastActive = Date.now()
      const c = useAchievements.getState().counters
      settle({ ...c, stillWater: true })
    }
  }, 30_000)

  return () => {
    unsub()
    window.clearTimeout(timer)
    window.clearInterval(idle)
    document.removeEventListener('visibilitychange', vis)
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) window.removeEventListener(ev, touch)
    onAchievementEvent(null)
  }
}
