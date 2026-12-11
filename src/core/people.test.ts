import { describe, expect, it } from 'vitest'
import { favoritesOf, orderCategories, primaryOf, sidebarGroups, sortName } from './people'

describe('favorites and name sorting', () => {
  it('orders favorites by hand, the rest as added, and leaves out me and non-favorites', () => {
    const p = (id: string, favorite: boolean, favOrder?: number, isMe?: boolean) => ({ id, favorite, favOrder, isMe })
    const out = favoritesOf([p('a', true), p('b', true, 1), p('c', false), p('d', true, 0), p('me', true, 0, true)])
    expect(out.map((x) => x.id)).toEqual(['d', 'b', 'a'])
  })
  it('sorts under the first or the last name', () => {
    const ann = { name: 'Ann Zed', first: 'Ann', last: 'Zed' }
    expect(sortName(ann, 'first')).toBe('Ann Zed')
    expect(sortName(ann, 'last')).toBe('Zed Ann')
    expect(sortName({ name: 'Madonna' }, 'last')).toBe('Madonna')
  })
})

describe('the address book in the sidebar', () => {
  const p = (name: string, categories: string[], extra: object = {}) => ({ name, categories, favorite: false, ...extra })
  it('lists each person once, under their primary category, the rest under Others', () => {
    const both = p('Ann', ['Friend', 'Coworker'])
    expect(primaryOf(both)).toBe('Friend')
    expect(primaryOf({ ...both, primaryCategory: 'coworker' })).toBe('Coworker')
    const groups = sidebarGroups([both, p('Bo', ['Coworker']), p('Cy', []), p('Di', ['Climbing']), p('Ed', ['Family'], { favorite: true }), p('Me', [], { isMe: true })])
    expect(groups.map((g) => [g.name, g.members.map((m) => m.name)])).toEqual([['Family', ['Ed']], ['Friend', ['Ann']], ['Coworker', ['Bo']], ['Climbing', ['Di']], ['Others', ['Cy']]])
  })
})

describe('the person’s own order of categories', () => {
  it('puts the ones they have ordered first, the rest after in the usual order', () => {
    expect(orderCategories(['Family', 'Friend', 'Coworker', 'Climbing'], ['climbing', 'Friend'])).toEqual(['Climbing', 'Friend', 'Family', 'Coworker'])
    const p = (name: string, c: string) => ({ name, categories: [c] })
    expect(sidebarGroups([p('A', 'Family'), p('B', 'Friend')], ['Friend']).map((g) => g.name)).toEqual(['Friend', 'Family'])
  })
})
