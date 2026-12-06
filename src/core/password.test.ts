import { describe, expect, it } from 'vitest'
import { passwordProblem } from './password'

describe('passwordProblem', () => {
  it('refuses short, common, leaked-style and patterned passwords', () => {
    for (const p of ['short', 'password', 'Password', 'P@ssw0rd', 'password123', 'Password2024!', '12345678', 'qwertyuiop', 'aaaaaaaa', 'abcdefgh', 'iloveyou']) expect(passwordProblem(p), p).not.toBeNull()
  })
  it('refuses the email in it', () => {
    expect(passwordProblem('nathan-rocks-9', { email: 'nathan@example.com' })).not.toBeNull()
  })
  it('accepts a good one', () => {
    expect(passwordProblem('mauve-teapot-glides-42')).toBeNull()
    expect(passwordProblem('Tr0ub4dor&3x', {})).toBeNull()
  })
})
