import { useMemo, type Ref } from 'react'
import { schematicOf, schematicSim } from '../circuit/board'
import type { Circuit } from '../circuit/types'
import { Bench, type BenchHandle, type BenchProps } from './Bench'
import { BoardBench } from './BoardBench'

export interface WorkbenchProps extends Omit<BenchProps, 'locked' | 'event' | 'board' | 'ref'> {
  xray: boolean
  /** The schematic a breadboard is built from. New parts take their place from it. */
  plan?: Circuit
  ref?: Ref<BenchHandle>
}

/** The table, the breadboard, or the live schematic of a breadboard: whatever the circuit and the view ask for. */
export function Workbench(props: WorkbenchProps) {
  if (!props.circuit.board) return <Bench {...props} />
  return props.view === 'schematic' ? <Drawing {...props} /> : <BoardBench {...props} />
}

function Drawing({ circuit, sim, hint: _, ...rest }: WorkbenchProps) {
  const drawn = useMemo(() => schematicOf(circuit), [circuit])
  return <Bench {...rest} circuit={drawn} board={circuit} sim={schematicSim(drawn, sim)} />
}
