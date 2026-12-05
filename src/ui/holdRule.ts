/**
 * The one rule for telling a drag from a scroll on a touch screen, used by everything that can be picked up by its body (rows, cards, pictures, events):
 * a finger that rests for HOLD_MS without wandering more than HOLD_SLOP px has picked the thing up; a finger that moves before that is scrolling.
 * (Anything with a visible grip is picked up straight away, with no hold; and every draggable thing also has a way to do the same without dragging at all.)
 */
export const HOLD_MS = 240
export const HOLD_SLOP = 10
