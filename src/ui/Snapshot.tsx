import { useMemo } from 'react'
import { schematicOf, schematicSim } from '../circuit/board'
import type { Box } from '../circuit/geometry'
import type { Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import type { View } from '../parts/art'
import { boardRegion } from './BoardBench'
import { BoardLayers } from './BoardView'
import { CircuitLayers, useRoutes } from './CircuitView'
import { PcbLayers, regionOf } from './PcbView'
import { Backdrop, circuitBox } from './stage'

interface Props {
  circuit: Circuit
  sim: Sim
  view: View
  xray?: boolean
  /** Written below the circuit. */
  caption?: string
}

const NOTHING: Box = { x: -200, y: -120, width: 400, height: 240 }

const grow = ({ x, y, width, height }: Box, by: number): Box => ({ x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by })

/** A whole circuit of any kind as a picture, without anything to press. */
export function Snapshot({ circuit, sim, view, xray = false, caption }: Props) {
  const mounted = !!circuit.board || !!circuit.pcb
  const drawn = useMemo(() => (mounted ? schematicOf(circuit) : circuit), [circuit, mounted])
  const routes = useRoutes(drawn)
  const onBoard = mounted && view === 'picture'
  const meters = circuit.parts.some((p) => p.type === 'meter') ? 'right' : undefined
  const region = !onBoard ? grow(circuitBox(drawn.parts, routes, 0) ?? NOTHING, 24) : circuit.pcb ? regionOf(circuit.pcb, meters) : grow(boardRegion(meters), 12)
  const box = caption ? { ...region, height: region.height + 34 } : region
  return (
    <div className={`snapshot ${view}${onBoard ? ' on-board' : ''}`}>
      <svg viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
        {caption && <Backdrop box={box} view={view} />}
        {!onBoard ? <CircuitLayers circuit={drawn} sim={mounted ? schematicSim(drawn, sim) : sim} routes={routes} view={view} />
          : circuit.pcb ? <PcbLayers circuit={circuit} sim={sim} side={0} check={null} meters={meters} />
          : <BoardLayers circuit={circuit} sim={sim} xray={xray} meters={meters} />}
        {caption && <text className="caption" x={box.x + box.width - 14} y={box.y + box.height - 12}>{caption}</text>}
      </svg>
    </div>
  )
}
