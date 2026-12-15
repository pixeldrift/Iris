import { describe, expect, it } from 'vitest'
import { copyTitle } from './duplicate'

const t = (...titles: string[]) => titles.map((title) => ({ title }))
describe('copyTitle', () => {
  it('adds 2, then counts on', () => {
    expect(copyTitle('Sweep floor', t('Sweep floor'))).toBe('Sweep floor 2')
    expect(copyTitle('Sweep floor', t('Sweep floor', 'Sweep floor 2'))).toBe('Sweep floor 3')
    expect(copyTitle('Sweep floor 2', t('Sweep floor', 'Sweep floor 2'))).toBe('Sweep floor 3')
    expect(copyTitle('sweep floor', t('Sweep floor 2'))).toBe('sweep floor 3')
  })
  it('names an untitled copy', () => expect(copyTitle('', [])).toBe('Untitled 2'))
})
