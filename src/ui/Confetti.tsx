import type { CSSProperties } from 'react'

const PIECES = 44
const COLORS = ['var(--cable-0)', 'var(--cable-1)', 'var(--cable-2)', 'var(--cable-3)', 'var(--cable-4)']
/** Spreads the pieces evenly, but without a visible pattern. */
const spread = (i: number, step: number) => (i * step) % 1

export const Confetti = () => (
  <div className="confetti" aria-hidden="true">
    {Array.from({ length: PIECES }, (_, i) => (
      <i
        key={i}
        style={{
          left: `${100 * spread(i, 0.618)}%`, background: COLORS[i % COLORS.length], animationDelay: `${spread(i, 0.37) * 0.9}s`, animationDuration: `${2.4 + spread(i, 0.71) * 1.6}s`,
          '--drift': `${Math.round(160 * (spread(i, 0.53) - 0.5))}px`, '--turns': `${Math.round(360 + 900 * spread(i, 0.29))}deg`,
        } as CSSProperties}
      />
    ))}
  </div>
)
