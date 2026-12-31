import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { names, outline } from '../levels/outline'
import { badgesOf, Certificate, CertificateButton } from './Certificate'

const first = names.slice(0, 4).map((l) => l.id)
const all = names.map((l) => l.id)
const draw = (done: string[], stars: string[] = [], repairs = 0) =>
  renderToStaticMarkup(<Certificate name="Ada" done={done} stars={stars} repairs={repairs} date={new Date('2027-01-07T12:00:00Z')} />)

describe('the certificate', () => {
  it('needs a badge, and a badge needs a whole chapter', () => {
    expect(badgesOf(first.slice(0, 3))).toEqual([])
    expect(badgesOf([...first, names[5].id])).toEqual([0])
    expect(badgesOf(all)).toHaveLength(outline.length)
    expect(renderToStaticMarkup(<CertificateButton done={first.slice(0, 3)} stars={[]} repairs={9} />)).toBe('')
    expect(renderToStaticMarkup(<CertificateButton done={first} stars={[]} repairs={0} />)).toContain('Certificate')
  })

  it('shows the name, the day, and what has been won', () => {
    const html = draw(first, ['switch', 'bypass'], 7)
    for (const text of ['Ada', 'January 7, 2027', '>4<', '>2<', '>7<', outline[0].title]) expect(html).toContain(text)
    expect(html).not.toContain(outline[1].title)
    expect(html.match(/class="medal"/g)).toHaveLength(1)
  })

  it('leaves out what has not been won yet', () => {
    const html = draw(first)
    expect(html).not.toContain('stars won')
    expect(html).not.toContain('circuits repaired')
  })

  it('has room for every badge', () => {
    const html = draw(all)
    expect(html.match(/class="medal"/g)).toHaveLength(outline.length)
    expect(html).toContain('--columns:10')
  })
})
