/** Text typed but not yet added, kept on this device so an interruption (app closed, phone call, crash) does not lose it. */
const PREFIX = 'lilac-kept:'

export function readKept(slot: string): string {
  try {
    return localStorage.getItem(PREFIX + slot) ?? ''
  } catch {
    return ''
  }
}

export function keep(slot: string, text: string) {
  try {
    if (text.trim()) localStorage.setItem(PREFIX + slot, text)
    else localStorage.removeItem(PREFIX + slot)
  } catch {
    /* storage full or blocked: nothing to do */
  }
}
