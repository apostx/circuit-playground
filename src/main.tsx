// @ts-nocheck
import './styles.css'
import './looks.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

// Drafts only: some progress and two finished circuits, so there is something to see at once.
const w = (...l) => l.map((e, i) => { const [a, z] = e.split(' ').map((x) => ({ part: x.split('.')[0], pin: +x.split('.')[1] })); return { id: 'w' + i, a, b: z, color: i % 5 } })
const P = (id, type, x, y, rot, e = {}) => ({ id, type, x, y, rot, ...e })
const own = { parts: [P('b1', 'battery', -200, 0, 90), P('s1', 'switch', -20, -120, 0, { closed: true }), P('s2', 'switch', -20, 20, 0, { closed: false }), P('l1', 'lamp', 200, -120, 0), P('l2', 'lamp', 200, 20, 0)], wires: w('b1.0 s1.0', 's1.1 l1.0', 'b1.0 s2.0', 's2.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1') }
const mix = { parts: [P('b1', 'battery', -240, 0, 90), P('s1', 'switch', -140, -140, 0, { closed: true }), P('r1', 'resistor', 120, -140, 0, { ohms: 220 }), P('d1', 'led', 260, 0, 90), P('c1', 'capacitor', -40, 0, 90, { uf: 4700 }), P('l1', 'lamp', 100, 0, 90)], wires: w('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 's1.1 c1.0', 'c1.1 b1.1', 'c1.0 l1.0', 'l1.1 c1.1') }

const KEY = 'circuit-playground:'
const put = (k, v) => localStorage.setItem(KEY + k, JSON.stringify(v))
try {
  if (!localStorage.getItem(KEY + 'drafts')) {
    put('drafts', 1)
    put('introduced', ['switch', 'resistor', 'led', 'capacitor', 'relay', 'board'])
    put('done', ['first-light', 'full-loop', 'wrong-end', 'short-circuit', 'switch', 'bypass', 'both', 'either', 'series', 'parallel'])
    put('circuit:own-switch', own)
    put('circuit:play', mix)
  }
} catch {}

const LOOKS = [['day', 'A · Nappal'], ['night', 'B · Este'], ['toy', 'C · Játékdoboz']]
const saved = () => { try { return localStorage.getItem('look') } catch { return null } }
const start = new URLSearchParams(location.search).get('look') ?? saved() ?? 'day'
document.documentElement.dataset.look = start

function Drafts() {
  const [look, setLook] = useState(start)
  const pick = (id) => {
    document.documentElement.dataset.look = id
    try { localStorage.setItem('look', id) } catch {}
    setLook(id)
  }
  return (
    <>
      <div className="app"><App /></div>
      {!location.search.includes('bare') && (
        <nav className="look-switch" translate="no">
          {LOOKS.map(([id, name]) => <button key={id} type="button" aria-pressed={look === id} onClick={() => pick(id)}>{name}</button>)}
        </nav>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<Drafts />)
