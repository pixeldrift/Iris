import { recovered } from './state/persist'
import { lazy, Suspense, useEffect } from 'react'
import { startAchievements } from './achievements/engine'
import { redo, undo } from './state/history'
import { useStore } from './state/store'
import { audioRunning, pauseAudio, resumeAudio, unlock } from './audio/engine'
import { applyAudio } from './state/store'
import { Decor } from './ui/Decor'
import { NameDialogHost } from './ui/NameDialog'
import { FeedbackHost } from './ui/FeedbackDialog'
import { PasswordHost } from './ui/PasswordDialog'
import { DialogHost } from './ui/dialogs'
import { PersonPickerHost } from './ui/PersonPicker'
import { ContextMenuHost } from './ui/contextMenu/ContextMenu'
import { DragLayer } from './ui/dnd'
import { ContactPromptHost, PersonDialog } from './ui/PeopleDialogs'
import { AccountHost } from './ui/Account'
import { SettingsDialog } from './ui/SettingsDialog'
import { DangerHost } from './ui/DangerZone'
import { ReminderHost } from './ui/Reminders'
import { NoticesHost } from './ui/ConnectDialogs'
import { LandscapeInput } from './ui/LandscapeInput'
import { ToastHost } from './ui/Toast'
import { Tour, TourStarter } from './ui/Tour'
import { TipOfTheDay } from './ui/Tips'
import { UpdateBubble } from './ui/UpdateBubble'
import { PushStatus } from './ui/PushStatus'
import { accountsConfigured } from './sync/auth'
import { NewTask, openCompose } from './ui/NewTask'
import { Sidebar } from './ui/Sidebar'
import { TaskDetail } from './ui/TaskDetail'
import { TopBar } from './ui/TopBar'
import { OverdueBar } from './ui/OverdueBar'
import { FocusHost } from './ui/FocusHost'
import { Board } from './ui/views/Board'
import { CalendarView } from './ui/views/Calendar'
import { ListView } from './ui/views/ListView'
import { AddressBook } from './ui/views/AddressBook'
import { Pond } from './ui/views/Pond'
import { Priority } from './ui/views/Priority'
import { Gravity } from './ui/views/Gravity'
import { Timeline } from './ui/views/Timeline'
import { Overview } from './ui/views/Overview'
import { useLandscapePhone } from './ui/useMedia'
import { startSafeArea } from './ui/safeArea'
import { Snow } from './ui/Snow'

// the spatial workspace (and Three.js with it) is only fetched when it is opened
const SpatialView = lazy(() => import('./spatial/SpatialView'))
const Spatial = () => (
  <Suspense fallback={<div className="grid h-full place-items-center text-sm text-ink-faint">Opening…</div>}>
    <SpatialView />
  </Suspense>
)
const VIEW = { pond: Pond, list: ListView, board: Board, priority: Priority, gravity: Gravity, calendar: CalendarView, timeline: Timeline, overview: Overview, spatial: Spatial }

export default function App() {
  const view = useStore((s) => s.view)
  const hasDetail = useStore((s) => s.selectedId !== null)
  const completedRetention = useStore((s) => s.settings.completedRetention)
  const pruneCompleted = useStore((s) => s.pruneCompleted)
  const land = useLandscapePhone()
  useEffect(() => startSafeArea(), [])
  useEffect(() => startAchievements(), [])
  const contacts = useStore((s) => s.scope.type === 'contacts')
  const View = contacts ? AddressBook : VIEW[view]

  useEffect(() => {
    applyAudio(useStore.getState().settings)
    // save the starting state at once: a first visit would otherwise store nothing until something changed (nothing else changes by this)
    useStore.setState({})
    // Browsers only allow audio after a gesture, and iOS only counts a finished tap (touchend / click), not the touch starting.
    // So keep trying on every tap until audio is really running, and wake it again whenever the app comes back.
    const events = ['touchend', 'pointerup', 'click', 'keydown'] as const
    const off = () => events.forEach((e) => window.removeEventListener(e, first, true))
    function first() {
      unlock()
      if (audioRunning()) off()
    }
    events.forEach((e) => window.addEventListener(e, first, true))
    const back = () => (document.visibilityState === 'visible' ? resumeAudio() : pauseAudio())
    document.addEventListener('visibilitychange', back)
    window.addEventListener('pageshow', back)
    window.addEventListener('pagehide', pauseAudio)
    return () => {
      off()
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('pageshow', back)
      window.removeEventListener('pagehide', pauseAudio)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Unfinished tasks planned for earlier days move forward: now, on return to the app, and each minute.
  useEffect(() => {
    const run = () => {
      useStore.getState().rollover()
    }
    run()
    const iv = window.setInterval(run, 60_000)
    const vis = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearInterval(iv)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])

  // A repeating task's checklist starts afresh when its week (or occurrence) rolls over, finished or not.
  const rollRepeats = useStore((s) => s.rollRepeats)
  useEffect(() => {
    if (recovered > 0) useStore.getState().showToast(recovered === 1 ? 'Recovered 1 unfinished item' : `Recovered ${recovered} unfinished items`)
  }, [])
  useEffect(() => {
    rollRepeats()
    const iv = window.setInterval(rollRepeats, 60_000)
    const vis = () => document.visibilityState === 'visible' && rollRepeats()
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearInterval(iv)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [rollRepeats])

  // Automatically archive completed tasks out of active views after the chosen retention period.
  useEffect(() => {
    if (completedRetention === 'never') return
    const run = () => pruneCompleted()
    run()
    const iv = window.setInterval(run, 60_000)
    const vis = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearInterval(iv)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [completedRetention, pruneCompleted])

  const fmtKey = useStore((s) => s.settings.dateFormat + s.settings.clockFormat)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.matches('input, textarea, select, [contenteditable]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
        return
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        window.dispatchEvent(new Event('lilac:search'))
      }
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        openCompose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    // a different date or clock style re-draws everything that writes one
    <div key={fmtKey} className="relative flex h-full overflow-hidden" style={{ paddingRight: 'var(--safe-r)' }}>
      <Decor />
      <Sidebar />
      <main className={`relative z-10 flex min-w-0 flex-1 flex-col transition-[padding] duration-300 ${land ? 'pl-0' : 'pl-[var(--sliver)] md:pl-0'} ${hasDetail && !land ? 'md:pr-[25.5rem]' : ''}`}>
        <TopBar onNew={() => openCompose()} />
        <OverdueBar />
        <div data-ctx-blank className="relative min-h-0 flex-1 px-3 pb-3 md:px-4 md:pb-4" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', ...(land ? { paddingTop: '0.75rem', paddingRight: 'calc(var(--rail) + 0.25rem)' } : {}) }}>
          {view !== 'spatial' && <Snow />}
          <View />
        </div>
      </main>
      <TaskDetail />
      <NewTask />
      <PersonDialog />
      <ContactPromptHost />
      <ReminderHost />
      <NoticesHost />
      <FocusHost />
      <LandscapeInput />
      <AccountHost />
      <SettingsDialog />
      <DangerHost />
      <DialogHost />
      <ContextMenuHost />
      <PersonPickerHost />
      <NameDialogHost />
      <FeedbackHost />
      <PasswordHost />
      <ToastHost />
      <TipOfTheDay />
      <TourStarter />
      <Tour />
      <UpdateBubble />
      {accountsConfigured && <PushStatus />}
      <DragLayer />
    </div>
  )
}
