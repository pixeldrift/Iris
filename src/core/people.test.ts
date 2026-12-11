import { describe, expect, it } from 'vitest'
import { canonCategory, canonPerson, favoritesOf, orderCategories, primaryOf, sidebarGroups, sortName } from './people'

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
    const both = p('Ann', ['Friends', 'Coworkers'])
    expect(primaryOf(both)).toBe('Friends')
    expect(primaryOf({ ...both, primaryCategory: 'coworkers' })).toBe('Coworkers')
    const groups = sidebarGroups([both, p('Bo', ['Coworkers']), p('Cy', []), p('Di', ['Climbing']), p('Ed', ['Family'], { favorite: true }), p('Me', [], { isMe: true })])
    expect(groups.map((g) => [g.name, g.members.map((m) => m.name)])).toEqual([['Family', ['Ed']], ['Friends', ['Ann']], ['Coworkers', ['Bo']], ['Climbing', ['Di']], ['Others', ['Cy']]])
  })
})

describe('the person’s own order of categories', () => {
  it('puts the ones they have ordered first, the rest after in the usual order', () => {
    expect(orderCategories(['Family', 'Friends', 'Coworkers', 'Climbing'], ['climbing', 'Friends'])).toEqual(['Climbing', 'Friends', 'Family', 'Coworkers'])
    const p = (name: string, c: string) => ({ name, categories: [c] })
    expect(sidebarGroups([p('A', 'Family'), p('B', 'Friends')], ['Friends']).map((g) => g.name)).toEqual(['Friends', 'Family'])
  })
})

describe('the starting categories are plural', () => {
  it('turns the old singular names into them, once, and leaves other names alone', () => {
    expect(['friend', 'Coworker', 'BUSINESS', 'Family', 'Climbing'].map(canonCategory)).toEqual(['Friends', 'Coworkers', 'Businesses', 'Family', 'Climbing'])
    const p = { categories: ['Friend', 'Friends', 'Climbing'], primaryCategory: 'friend' }
    expect(canonPerson(p)).toEqual({ categories: ['Friends', 'Climbing'], primaryCategory: 'Friends' })
    const same = { categories: ['Friends'] }
    expect(canonPerson(same)).toBe(same)
  })
})
