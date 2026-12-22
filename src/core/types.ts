// Pure domain model. No React, no DOM: this file and the rest of src/core are
// the part that gets ported 1:1 to Swift (structs + pure functions).

/** How a task repeats. `from` is the first date of the series (a task's own `day` takes over when set). */
export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  /** Every n days / weeks / months / years. */
  interval: number
  /** Weekly: weekdays (0 = Sunday). Empty/absent = the weekday of `from`. */
  byDay?: number[]
  /** Monthly: day of the month (absent = the day of `from`; 31 in a short month means its last day). */
  monthDay?: number
  /** Monthly, with one weekday in `byDay`: the nth such weekday of the month (1-4, or -1 for the last): "the third Tuesday". */
  nth?: number
  /** Chosen with the Custom option (so the full controls stay open). */
  custom?: boolean
  from: string
  /** The last day the series can fall on (inclusive). */
  until?: string
  /** Or: how many times in all (the skipped ones still count). */
  count?: number
  /** A goal: this many times in each day / week / month (`freq`, with `interval` 1) instead of on set days. Each time is a date in the task's `log` (a date may repeat). */
  goal?: number
  /** A goal's own start of the week (a weekday 0-6) or month (a day 1-28), instead of the settings' week / the 1st. */
  begins?: number
  /** Single occurrences that are skipped (`YYYY-MM-DD`). */
  skip?: string[]
}

export type TaskKind = 'task' | 'idea' | 'list' | 'event'

/** How a list's entries are marked: check boxes, bullets, or automatic numbers. */
export type ListStyle = 'check' | 'bullet' | 'number'

export interface ListItem {
  id: string
  text: string
  done: boolean
  /** How far in it sits (0 or absent: at the left): the entries after it that are deeper are inside it. */
  depth?: number
}
export type TaskStatus = 'todo' | 'doing' | 'done'
export type TaskSize = 'quick' | 'small' | 'medium' | 'big'

export interface Task {
  id: string
  /** Being set up in the quick-add box: kept out of every view, count and sync until placed. */
  draft?: boolean
  /** The shared workspace it lives in; absent = the person's own. */
  workspaceId?: string
  /** In a shared group: the member (a user id) it is given to. */
  /** The group and person tags in the order they were added (folder or person ids). */
  tagOrder?: string[]
  /** Who it is given to, in a shared group (more than one is fine). `assigneeId` is the older single field. */
  assigneeIds?: string[]
  assigneeId?: string
  title: string
  notes: string
  kind: TaskKind
  /** The entries of a `list` (a grocery list, say), and how they are marked. */
  items: ListItem[]
  listStyle: ListStyle
  /** For a repeating task with a checklist or a count: the period (a goal's week, or the occurrence's date) its ticks belong to; when it changes the entries are unticked. */
  itemsFor?: string
  /** A checklist keeps its checked entries at the bottom. */
  listDoneLast?: boolean
  /** Events: start and end time (`HH:MM`, 24h) on the day it is planned for, and where it is. */
  time: string | null
  endTime: string | null
  place: string
  /** The dates a repeating task or habit was done. */
  log: string[]
  /** A repeating task or habit. Each occurrence is ticked off in `log`; the task itself is never "done". */
  repeat: Recurrence | null
  /** Events: any number of reminders, each as minutes before the start (0 = at the start). */
  alerts: number[]
  /** Which of those have already gone off (`<start ms>:<minutes>`), so each fires once per occurrence. */
  alertsDone: string[]
  /** An alert: when to nudge (epoch ms), and whether it has already gone off. */
  remindAt: number | null
  /** A reminder set relative to the item's day or deadline ("a day before"): how many days. It follows the date if it moves. */
  remindBefore?: number | null
  reminded: boolean
  /** The same for the deadline: a reminder of its own, apart from the one for the day you plan to do it. */
  dueRemindAt?: number | null
  dueRemindBefore?: number | null
  dueReminded?: boolean
  status: TaskStatus
  /** Its column in the Progress view when its group defines custom stages (by stage id); else derived from `status`. */
  stage?: string | null
  /** How far along it is, 0 to 100 (for things with a check box). Moving between columns and the slider keep it and the column in step. */
  progress?: number
  /** A count kept by hand instead of a list: `done` out of `total` (12 of 20 essays). It sets `progress`. */
  tally?: { done: number; total: number } | null
  /** Its place in its column of the Progress view when put there by hand (lower is higher up); items without one follow, by weight. */
  rank?: number | null
  /** The order among items of exactly equal priority (set when one is dragged among them in a priority sort; otherwise they go alphabetically). */
  tie?: number | null
  /** How big it is, in four steps (see `SIZES`). Absent or null = not said, which counts as small. */
  size?: TaskSize | null
  /** 0..1 soft weights. Never shown to the user as numbers. */
  importance: number
  urgency: number
  /** Position on the pond canvas, as a fraction of its size (0..1). */
  x: number
  y: number
  /** Local calendar dates, `YYYY-MM-DD`. */
  start: string | null
  /** The deadline. */
  due: string | null
  /** The time of day it is due (`HH:MM`), when the deadline is more than a day. */
  dueTime?: string | null
  /** A notion's pictures, small JPEG data URLs. `image` remains the first/cover image for older clients. */
  images?: string[]
  /** The sharp version of each picture in `images` (same order; '' where there is none): an id of a picture kept on this device and in the account. */
  full?: string[]
  /** Legacy/cover picture, kept in sync with the first entry in images. */
  image?: string
  /** With a picture: false = leave it untinted (the bubble's outer ring still takes the group's color). Absent or true = tinted. */
  imageTint?: boolean
  /** The day you plan to do it. Optional and separate from `due`; falls back to `due`. */
  day: string | null
  /** Carry over to the next day when not finished. Defaults to on. */
  rollover: boolean
  /** Weekdays (0 = Sunday) it can be done on, e.g. a class that meets Mon/Wed/Fri. null = any day. */
  days: number[] | null
  /** Folder ids. A task can live in many folders (tags). */
  folderIds: string[]
  /** People tagged on this task. */
  personIds: string[]
  /** The user said "no thanks" to adding contact details for this task. */
  contactDeclined?: boolean
  createdAt: number
  completedAt: number | null
  /** An event that was checked off by itself after it ended (once only: if it is un-checked it stays open). */
  autoCompleted?: boolean
  /** Automatically hidden from active views after the retention period; remains in the Completed archive. */
  archived?: boolean
}

/** The flower drawn for a folder (artwork: src/assets/flowers/<shape>.svg). */
export type FlowerShape =
  | 'blossom'
  | 'daisy'
  | 'rose'
  | 'lily'
  | 'iris'
  | 'tulip'
  | 'poppy'
  | 'cosmos'
  | 'pinwheel'
  | 'sunflower'
  | 'hibiscus'
  | 'bell'

export interface Folder {
  id: string
  /** As on Task. */
  workspaceId?: string
  name: string
  parentId: string | null
  /** Hue 0..360 used for the folder's dot and chips. */
  hue: number
  shape: FlowerShape
  /** Manual order among siblings. */
  sort: number
  /** Custom Progress stages for items in this group (two or more); absent = Pending / In Progress / Completed. */
  stages?: { id: string; name: string }[]
  /** The percent at which an item enters each column, by position (so reordering the columns does not move them). First is 0, last 100. */
  stagePercents?: number[]
  createdAt: number
}

export interface Person {
  id: string
  /** The full name as shown (first + last). */
  name: string
  first?: string
  last?: string
  /** The signed-in person's own entry (created from their account). */
  isMe?: boolean
  /** Labels like Family or Friends, for grouping the address book. */
  categories?: string[]
  /** The one of `categories` this person is listed under in the sidebar (they appear under every one in the address book). Absent = the first. */
  primaryCategory?: string
  phone: string
  email: string
  /** The address as one line (always kept in step with the parts below). */
  address: string
  street?: string
  city?: string
  state?: string
  zip?: string
  notes: string
  hue: number
  /** Hearted people are the ones kept as shortcuts in the sidebar. */
  favorite: boolean
  /** Where a favorite sits in the sidebar (lower comes first); people without one follow in the order they were added. */
  favOrder?: number
  /** Any number of further phone numbers, emails, addresses, links or notes (Home, Work, Mobile…). */
  extras?: PersonExtra[]
  /** `YYYY-MM-DD`, or `--MM-DD` when the year isn't known. */
  birthday?: string | null
  /** Where they work or study. */
  company?: string
  /**
   * Set when this entry is connected to someone who uses Lilac: `got` lists the fields they share and keep up to date.
   * An entry with no `link` is one you keep yourself.
   */
  link?: { userId: string; got: string[] }
  /** A small portrait (a 256px JPEG as a data address), kept on this contact only. */
  photo?: string
  /** The email you last offered an invitation to connect to (so it is not asked again for the same address). */
  invited?: string
  createdAt: number
}

export interface PersonExtra {
  id: string
  kind: 'phone' | 'email' | 'address' | 'link' | 'other'
  label: string
  value: string
}

/** Virtual folders computed from the calendar; they are not stored. */
export type Scope =
  | { type: 'all' }
  | { type: 'inbox' }
  /** Late and still open: tasks past their date and events that ended without being checked off. */
  | { type: 'overdue' }
  | { type: 'completed'; period?: 'all' | 'today' | 'week' | 'month' | 'range'; from?: string; to?: string }
  | { type: 'folder'; id: string }
  | { type: 'person'; id: string }
  /** The address book: everyone, hearted or not. Not a filter, a page of its own. */
  | { type: 'contacts' }
  | { type: 'day'; date: string }
  /** Several filters at once: different kinds must all hold (a group AND a person), several of one kind are alternatives (this group OR that). */
  | { type: 'multi'; parts: Scope[] }

export type ViewId = 'pond' | 'list' | 'board' | 'flower' | 'priority' | 'gravity' | 'calendar' | 'timeline' | 'overview' | 'spatial'

export type SortKey = 'flow' | 'due' | 'created' | 'title' | 'importance' | 'urgency' | 'size' | 'group' | 'manual'

/** How the pond clusters its bubbles. `free` keeps your own placement. */
export type PondGroup = 'free' | 'folder' | 'due' | 'kind' | 'person'
