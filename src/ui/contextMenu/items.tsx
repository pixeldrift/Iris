import { addDays, today } from '../../core/dates'
import { tint } from '../../core/color'
import { pathLabel } from '../../core/folders'
import { repeatOf, isDoneNow } from '../../core/recurrence'
import { SIZES } from '../../core/size'
import { useStore } from '../../state/store'
import { accountsConfigured } from '../../sync/auth'
import { useConnect } from '../../sync/connect'
import { assignToUser, deleteGroup, shareTask } from '../../sync/share'
import { askConfirm } from '../dialogs'
import { askName } from '../NameDialog'
import { openCompose } from '../NewTask'
import { openInvite } from '../ConnectDialogs'
import { openPerson } from '../PeopleDialogs'
import { askPerson } from '../PersonPicker'
import { FlowerGrid, SwatchGrid } from '../FlowerPicker'
import { Flower } from '../Flower'
import { Avatar } from '../shared'
import { IconAll, IconBell, IconCalendar, IconCalendarPlus, IconChevron, IconCopy, IconFolder, IconFolderPlus, IconFunnel, IconHeart, IconInfo, IconLink, IconList, IconPencil, IconPerson, IconPersonAdd, IconPersonCheck, IconPlus, IconSize, IconTrash } from '../icons'
import { openShareDialog } from '../ShareDialog'
import { confirmDeleteFolder } from '../sidebar/confirmDelete'
import type { Person, Task } from '../../core/types'
import type { MenuItem } from './ContextMenu'
import type { CtxTarget } from './targets'

const st = () => useStore.getState()

/** The tomorrow-morning time reminders offer elsewhere: 9:00 the next day. */
const tomorrowAt9 = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(9, 0, 0, 0)
  return d.getTime()
}

/** People to choose from in a submenu: your favorites (a few), then "Other…" for the whole address book in a box. */
function sharePicker(t: Task, mode: 'share' | 'assign'): MenuItem {
  const s = st()
  const sharing = mode === 'share'
  // sharing needs someone connected to a Lilac account; assigning can name anyone in the address book (an unconnected person only keeps a local mark)
  const pool = s.people.filter((p) => !p.isMe && (sharing ? !!p.link?.userId : true))
  const favorites = pool.filter((p) => p.favorite).slice(0, 8)
  const toast = (m: string) => st().showToast(m)
  const go = async (p: Person, role: 'editor' | 'viewer' = 'editor') => {
    try {
      if (sharing) {
        await shareTask(t, p.link!.userId, role)
        toast(`Shared with ${p.name} (${role === 'editor' ? 'can edit' : 'can view'}).`)
      } else {
        await assignToUser(t, p.link?.userId ?? p.id, p.link?.userId ? 'link' : 'local')
        toast(`Assigned to ${p.name}.`)
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That did not work.')
    }
  }
  return {
    label: sharing ? 'Share with' : 'Assign to',
    icon: sharing ? <IconPersonAdd size={15} /> : <IconPersonCheck size={15} />,
    sub: [
      ...favorites.map((p) => ({ label: p.name, icon: <Avatar person={p} size={16} />, run: () => void go(p) }) as MenuItem),
      {
        label: pool.length ? 'Other…' : sharing ? 'Nobody connected yet' : 'Address book is empty',
        run: async () => {
          if (!pool.length) return toast(sharing ? 'Connect with someone from the address book first.' : 'Add someone to the address book first.')
          const r = await askPerson({ title: sharing ? 'Share with' : 'Assign to', hint: sharing ? 'People you are connected with.' : undefined, people: pool, roles: sharing })
          if (r) void go(r.person, r.role)
        },
      },
    ],
  }
}

function taskMenu(id: string): MenuItem[] {
  const s = st()
  const t = s.tasks.find((x) => x.id === id)
  if (!t) return []
  const done = isDoneNow(t)
  const repeats = !!repeatOf(t)
  const now = today()
  const day = (label: string, iso: string | null): MenuItem => ({ label, run: () => s.setDay(id, iso), checked: t.day === iso })
  const groups = s.folders.filter((f) => !t.folderIds.includes(f.id)).map((f) => ({ f, label: pathLabel(s.folders, f.id) })).sort((a, b) => a.label.localeCompare(b.label))
  const people = s.people.filter((p) => !p.isMe && !t.personIds.includes(p.id))
  return [
    { label: 'Open', icon: <IconChevron size={15} />, run: () => s.select(id) },
    { label: repeats ? (done ? 'Ticked today' : 'Tick off today') : done ? 'Completed' : 'Complete task', checkbox: done, run: () => s.toggleDone(id) },
    { label: 'Duplicate', icon: <IconCopy size={15} />, run: () => { const c = s.duplicateTask(id); if (c) s.showToast(`Copied as “${st().tasks.find((x) => x.id === c)?.title}”.`) } },
    'sep',
    {
      label: 'Remind me',
      icon: <IconBell size={15} />,
      sub: [
        { label: 'In 10 minutes', run: () => s.setReminder(id, Date.now() + 10 * 60_000) },
        { label: 'In an hour', run: () => s.setReminder(id, Date.now() + 60 * 60_000) },
        { label: 'Tomorrow morning', run: () => s.setReminder(id, tomorrowAt9()) },
        ...(t.remindAt ? [{ label: 'No reminder', run: () => s.setReminder(id, null) } as MenuItem] : []),
      ],
    },
    { label: 'Plan for', icon: <IconCalendar size={15} />, sub: [day('Today', now), day('Tomorrow', addDays(now, 1)), day('No day', null)] },
    { label: 'Size', icon: <IconSize size={15} />, sub: [...SIZES.map((z) => ({ label: z.label, checked: t.size === z.id, run: () => s.updateTask(id, { size: z.id }) })), { label: 'Not said', checked: !t.size, run: () => s.updateTask(id, { size: null }) }] },
    ...(groups.length ? [{ label: 'Move to group', icon: <IconFolder size={15} />, sub: groups.map(({ f, label }) => ({ label, run: () => (t.folderIds.length === 1 ? s.moveMembership(id, t.folderIds[0], f.id) : s.addToFolder(id, f.id)) })) } as MenuItem] : []),
    ...(accountsConfigured ? [sharePicker(t, 'share'), sharePicker(t, 'assign')] : []),
    ...(people.length ? [{ label: 'Add a person', icon: <IconPerson size={15} />, sub: people.slice(0, 40).map((p) => ({ label: p.name, run: () => s.addPerson(id, p.id) })) } as MenuItem] : []),
    'sep',
    {
      label: 'Delete',
      icon: <IconTrash size={15} />,
      danger: true,
      run: async () => {
        if (await askConfirm({ title: 'Delete this item?', message: `“${t.title || 'Untitled'}” will be deleted.`, confirmLabel: 'Delete', cancelLabel: 'Keep', danger: true })) s.deleteTask(id)
      },
    },
  ]
}

function folderMenu(id: string): MenuItem[] {
  const s = st()
  const f = s.folders.find((x) => x.id === id)
  if (!f) return []
  return [
    { label: 'Show only this group', icon: <IconFunnel size={15} />, run: () => s.setScope({ type: 'folder', id }) },
    { label: 'Add a task here', icon: <IconPlus size={15} />, run: () => openCompose(null, { folderIds: [id] }) },
    {
      label: 'New subgroup',
      icon: <IconFolderPlus size={15} />,
      run: async () => {
        const name = await askName(`New subgroup in “${f.name}”`, 'Name', 'Create')
        if (name) st().addFolder(name, id)
      },
    },
    {
      label: 'Rename',
      icon: <IconPencil size={15} />,
      run: async () => {
        const name = await askName(`Rename “${f.name}”`, 'New name', 'Rename')
        if (name) st().renameFolder(id, name)
      },
    },
    { label: 'Flower', icon: <Flower hue={f.hue} shape={f.shape} size={15} mono />, panel: (close) => <FlowerGrid value={f.shape} hue={f.hue} onPick={(shape) => { st().updateFolder(id, { shape }); close() }} /> },
    { label: 'Color', icon: <span className="block h-3.5 w-3.5 rounded-full" style={{ background: `${tint(f.hue, 62, 70)}` }} />, panel: (close) => <SwatchGrid value={f.hue} onPick={(hue) => { st().updateFolder(id, { hue }); close() }} /> },
    ...(accountsConfigured ? [{ label: f.workspaceId ? 'Sharing' : 'Share', icon: <IconPersonAdd size={15} />, run: () => openShareDialog(id) } as MenuItem] : []),
    'sep',
    {
      label: 'Delete',
      icon: <IconTrash size={15} />,
      danger: true,
      run: async () => {
        const choices = await confirmDeleteFolder(f, st().folders)
        if (choices) void deleteGroup(f, choices)
      },
    },
  ]
}

function personMenu(id: string): MenuItem[] {
  const s = st()
  const p = s.people.find((x) => x.id === id)
  if (!p) return []
  const mail = p.email.trim()
  const canInvite = useConnect.getState().loaded && !p.isMe && !p.link && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)
  return [
    { label: 'Open', icon: <IconInfo size={15} />, run: () => openPerson({ id }) },
    { label: 'Edit', icon: <IconPencil size={15} />, run: () => openPerson({ id, edit: true }) },
    { label: p.favorite ? 'Remove from favorites' : 'Add to favorites', icon: <IconHeart size={15} filled={!!p.favorite} />, run: () => s.togglePersonFavorite(id) },
    { label: 'Show their tasks', icon: <IconList size={15} />, run: () => s.setScope({ type: 'person', id }) },
    { label: 'Add a task for them', icon: <IconPlus size={15} />, run: () => openCompose(null, { personIds: [id] }) },
    ...(canInvite ? [{ label: 'Invite to connect', icon: <IconLink size={15} />, run: () => openInvite(p) } as MenuItem] : []),
    ...(p.isMe
      ? []
      : ([
          'sep',
          {
            label: 'Delete',
            icon: <IconTrash size={15} />,
            danger: true,
            run: async () => {
              if (await askConfirm({ title: 'Delete this contact?', message: `“${p.name}” will be removed from your address book.`, confirmLabel: 'Delete', cancelLabel: 'Keep', danger: true })) st().deletePerson(id)
            },
          },
        ] as MenuItem[])),
  ]
}

function dayMenu(date: string): MenuItem[] {
  const s = st()
  return [
    { label: 'New task on this day', icon: <IconPlus size={15} />, run: () => openCompose(null, null, (id) => st().setDay(id, date)) },
    { label: 'New event on this day', icon: <IconCalendarPlus size={15} />, run: () => openCompose(null, { kind: 'event' }, (id) => st().setDay(id, date)) },
    { label: 'Show this day', icon: <IconCalendar size={15} />, run: () => s.setScope({ type: 'day', date }) },
  ]
}

function blankMenu(): MenuItem[] {
  const s = st()
  const filtered = s.scope.type !== 'all' || s.search.trim() !== ''
  return [
    { label: 'New task', icon: <IconPlus size={15} />, run: () => openCompose() },
    ...(filtered ? [{ label: 'Show everything', icon: <IconAll size={15} />, run: () => { s.setScope({ type: 'all' }); s.setSearch('') } } as MenuItem] : []),
  ]
}

/** What a right-click offers on each kind of thing. */
export function menuFor(t: CtxTarget): MenuItem[] {
  switch (t.kind) {
    case 'task': return taskMenu(t.id)
    case 'folder': return folderMenu(t.id)
    case 'person': return personMenu(t.id)
    case 'day': return dayMenu(t.id)
    case 'blank': return blankMenu()
  }
}
