import { useMemo } from 'react'
import type { Circuit } from '../circuit/types'
import { starLevel, type Star } from '../levels/stars'
import { loadCircuit } from '../circuits'
import { LevelScreen, type ScreenProps } from './LevelScreen'

interface Props extends ScreenProps {
  star: Star
  /** The level with the next star to win. */
  next: string | null
  onDone: (level: string) => void
  onPlay: (c: Circuit) => void
}

/** The second problem of a level. It goes on with the circuit that solved the first one. */
export function StarScreen({ star, next, onDone, ...rest }: Props) {
  const { origin, level } = useMemo(() => starLevel(star, loadCircuit(star.level)), [star])
  return <LevelScreen {...rest} level={level} next={null} allDone={false} isLast={false} onDone={() => onDone(star.level)} star={{ origin, next }} />
}
