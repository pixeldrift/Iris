// Whether the welcome ("this is just an example") has been dismissed on this device.

const KEY = 'lilac-welcomed'

/** Whether the welcome has been dismissed on this device ("Explore the demo"). */
export const welcomed = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
export const remember = () => {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* it just shows again next time */
  }
}

