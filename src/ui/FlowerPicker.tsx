import { GRAY, tint } from '../core/color'
import { FLOWER_SHAPES, Flower, type FlowerShape } from './Flower'
import { IconCheck } from './icons'

/** The colours a group can be given (a hue each, and gray). */
export const SWATCHES = [285, 320, 345, 20, 40, 90, 150, 175, 200, 230, 255, GRAY]

/** The flowers to choose from: a 4 x 3 grid, the chosen one ringed. Used in the group options and the right-click menu. */
export function FlowerGrid({ value, hue, onPick }: { value?: FlowerShape; hue: number; onPick: (shape: FlowerShape) => void }) {
  return (
    <div role="listbox" aria-label="Flower" className="grid grid-cols-4 gap-0.5">
      {FLOWER_SHAPES.map((x) => (
        <button
          key={x.id}
          type="button"
          role="option"
          aria-selected={value === x.id}
          aria-label={x.label}
          onClick={() => onPick(x.id)}
          className="grid h-8 place-items-center rounded-lg transition hover:bg-lilac-100/60"
        >
          <span className={`grid h-[1.4rem] w-[1.4rem] place-items-center rounded-full ${value === x.id ? 'ring-2 ring-lilac-500 ring-offset-1 ring-offset-white/80' : ''}`}>
            <Flower hue={hue} shape={x.id} size={19} mono />
          </span>
        </button>
      ))}
    </div>
  )
}

/** The colours to choose from: a 4 x 3 grid, the chosen one ringed and ticked. */
export function SwatchGrid({ value, onPick }: { value: number; onPick: (hue: number) => void }) {
  return (
    <div className="grid grid-cols-4 gap-0.5">
      {SWATCHES.map((h) => (
        <button key={h} type="button" onClick={() => onPick(h)} aria-label={h === GRAY ? 'Color gray' : `Color ${h}`} aria-pressed={value === h} className="grid h-8 place-items-center rounded-lg transition hover:bg-lilac-100/60">
          <span className={`grid h-[1.4rem] w-[1.4rem] place-items-center rounded-full ${value === h ? 'ring-2 ring-lilac-500 ring-offset-1 ring-offset-white/80' : ''}`} style={{ background: `${tint(h, 62, 78)}` }}>
            {value === h && <IconCheck size={11} />}
          </span>
        </button>
      ))}
    </div>
  )
}
