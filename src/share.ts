import { parseCircuit } from './circuit/edit'
import type { Circuit, Part } from './circuit/types'

/** A link carries the whole circuit behind the #, so nothing has to be stored on a server. */
export const SHARED = 'circuit-'

const MAX_BYTES = 60_000
const MAX_PARTS = 30
const MAX_WIRES = 120
/** Beyond the edge of any table. */
const FAR = 2000

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) => new Blob([bytes]).stream().pipeThrough(by)

const toText = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export async function toCode({ parts, wires, board, pcb }: Circuit): Promise<string> {
  // The wires of a circuit board follow from its copper.
  const json = JSON.stringify({ parts, wires: pcb ? [] : wires, board, pcb })
  const packed = await new Response(through(new TextEncoder().encode(json), new CompressionStream('deflate-raw'))).arrayBuffer()
  return toText(new Uint8Array(packed))
}

/** Reads no more than a circuit can need, however much a link unpacks to. */
async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = through(bytes, new DecompressionStream('deflate-raw')).getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (let size = 0; ; ) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.length
    if (size > MAX_BYTES) {
      void reader.cancel()
      throw new Error('too long')
    }
    text += decoder.decode(value, { stream: true })
  }
}

const isId = (id: string) => /^\w{1,8}$/.test(id)
const flag = (on: unknown) => (on === true ? true : undefined)

/** Links come from anywhere, so only what the page knows gets in. */
export async function fromCode(code: string): Promise<Circuit | null> {
  try {
    const c = parseCircuit(JSON.parse(await unpack(toBytes(code))))
    if (!c || c.parts.length > MAX_PARTS || c.wires.length > MAX_WIRES) return null
    if (![...c.parts, ...c.wires].every(({ id }) => isId(id)) || c.parts.some((p) => Math.abs(p.x) > FAR || Math.abs(p.y) > FAR)) return null
    const parts = c.parts.map(({ id, type, x, y, rot, closed, out, ohms, unmarked, knob, shine, heat, lean, tint, uf, mode, fault, holes, pads, tips }): Part => ({
      id, type, x, y, rot, ohms, knob, shine, heat, lean, tint, uf, mode, holes, pads, tips, closed: type === 'switch' ? closed === true : undefined, out: flag(out), unmarked: flag(unmarked), fault: flag(fault),
    }))
    const wires = c.wires.map(({ id, a, b, color, fault }) => ({ id, a: { part: a.part, pin: a.pin }, b: { part: b.part, pin: b.pin }, color, fault: flag(fault) }))
    return JSON.parse(JSON.stringify({ ...c, parts, wires }))
  } catch {
    return null
  }
}
