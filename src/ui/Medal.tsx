import { chapters } from '../levels/levels'
import { partText, type InfoTopic } from '../texts'
import { chapterColor } from '../theme'
import { MiniTopic } from './Mini'

const isTopic = (badge: string): badge is InfoTopic => badge in partText

/** Sixteen soft teeth around the edge of the medal. */
const EDGE = `M${Array.from({ length: 32 }, (_, i) => {
  const [r, angle] = [i % 2 ? 41 : 46, (i * Math.PI) / 16]
  return `${(r * Math.cos(angle)).toFixed(1)} ${(r * Math.sin(angle)).toFixed(1)}`
}).join('L')}Z`

/** What a badge shows: a part, or a sign. */
export const Sign = ({ badge }: { badge: string }) => (
  <span className="sign" aria-hidden="true" translate="no">{isTopic(badge) ? <MiniTopic topic={badge} view="picture" /> : badge}</span>
)

/** The badge of a chapter, or one with another sign in its color. Until it is won, only its outline shows. */
export function Medal({ chapter, won = true, sign }: { chapter: number; won?: boolean; sign?: string }) {
  const badge = sign ?? chapters[chapter].badge
  return (
    <span className={`medal${won ? '' : ' open'}`} style={chapterColor(chapter)} aria-hidden="true" translate="no">
      <svg viewBox="-50 -50 100 122">
        {won ? (
          <>
            <path className="medal-ribbon" d="M-26 26L-34 70L-18 60L-6 70L0 34ZM26 26L34 70L18 60L6 70L0 34Z" />
            <path className="medal-edge" d={EDGE} />
            <circle className="medal-face" r="33" />
          </>
        ) : <circle className="medal-slot" r="38" />}
      </svg>
      {won && <Sign badge={badge} />}
    </span>
  )
}
