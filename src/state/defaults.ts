import { seedData } from '../core/seed'
import * as sound from '../audio/engine'
import type { Settings } from './types'

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

export const initial = seedData()

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  sfxDrops: true,
  sfxChimes: true,
  sfxPops: true,
  ambient: false,
  volume: 0.7,
  drift: true,
  sizeByPriority: true,
  showEmptyGroups: true,
  backdrops: { same: true, all: { id: null, clarity: 0.35 }, pond: { id: null, clarity: 0.35 }, spatial: { id: null, clarity: 0.35 } },
  showDone: false,
  completedRetention: 'never',
  sortKey: 'flow',
  sortSecondaryKey: null,
  sortDesc: false,
  pondGroup: 'free',
  sidebarSpace: 0.5,
  timelineLegend: true,
  themeHue: 271,
  priorityScale: 1,
  categoryOrder: [],
  tooltips: true,
  viewsClearFilters: false,
  hiddenViews: [],
  viewOrder: [],
  quickAdd: 'auto',
  bubbleBest: 0,
  flowerBest: 0,
  slingBest: 0,
  flowerProgress: null,
  bubbleProgress: null,
  popStats: { popped: 0, points: 0, best: 0, games: 0, ms: 0 },
  limitPlay: true,
  snow: true,
  autoUrgency: true,
  systemNotifications: true,
  notifyShared: false,
  autoRemind: true,
  autoCompleteEvents: false,
  dayEndsAt: 4,
  playGate: { usedMs: 0, lockUntil: 0, level: 0, lastLockAt: 0 },
  dateFormat: 'us',
  clockFormat: '12',
}

export const applyAudio = (s: Settings) =>
  sound.setAudioConfig({
    master: s.sound,
    drops: s.sfxDrops,
    chimes: s.sfxChimes,
    pops: s.sfxPops,
    ambient: s.ambient,
    volume: s.volume,
  })

