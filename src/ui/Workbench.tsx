import { useMemo, type Ref } from 'react'
import { schematicOf, schematicSim } from '../circuit/board'
import { inNetColors, type Side } from '../circuit/pcb'
import type { Circuit } from '../circuit/types'
import { Bench, type BenchHandle, type BenchProps } from './Bench'
import { BoardBench } from './BoardBench'
import { PcbBench } from './PcbBench'

export interface WorkbenchProps extends Omit<BenchProps, 'board' | 'ref'> {
  /** Look through a breadboard. */
  xray: boolean
  /** The side of a circuit board to draw on. */
  side: Side
  /** The schematic a board is built from. New parts take their place from it. */
  plan?: Circuit
  /** Tells which connection of the plan the learner is pointing at. */
  onNet?: (net: number | null) => void
  ref?: Ref<BenchHandle>
}

/** The table, a breadboard, a circuit board, or the live schematic of a board: whatever the circuit and the view ask for. */
export function Workbench(props: WorkbenchProps) {
  const { circuit, view } = props
  if (!circuit.board && !circuit.pcb) return <Bench {...props} />
  if (view === 'schematic') return <Drawing {...props} />
  return circuit.pcb ? <PcbBench {...props} /> : <BoardBench {...props} />
}

function Drawing({ circuit, sim, hint: _, ...rest }: WorkbenchProps) {
  const drawn = useMemo(() => {
    const drawn = schematicOf(circuit)
    return circuit.pcb && rest.plan ? inNetColors(drawn, rest.plan) : drawn
  }, [circuit, rest.plan])
  return <Bench {...rest} circuit={drawn} board={circuit} sim={schematicSim(drawn, sim)} />
}
