/** Everything that a style sheet can change about the drawing. */
const LOOKS = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'visibility',
  'paint-order', 'mix-blend-mode', 'filter', 'transform', 'transform-origin', 'transform-box', 'stop-color', 'stop-opacity', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-anchor', 'dominant-baseline',
]
/** The longer side of the picture, in pixels. */
const LONG = 1600

/** A copy that looks the same without the style sheets of the page. */
function plain(from: Element): Element | null {
  const style = getComputedStyle(from)
  if (style.display === 'none') return null
  const to = from.cloneNode(false) as Element
  to.removeAttribute('class')
  to.setAttribute('style', LOOKS.map((name) => `${name}:${style.getPropertyValue(name)}`).join(';'))
  for (const child of from.childNodes) {
    const copy = child instanceof Element ? plain(child) : child.cloneNode()
    if (copy) to.append(copy)
  }
  return to
}

const covers = (range: string, code: number) =>
  range === '' || range.split(',').some((part) => {
    const [from, to = from] = part.trim().replace(/^u\+/i, '').split('-').map((hex) => parseInt(hex, 16))
    return code >= from && code <= to
  })

const asData = async (url: string) => {
  const blob = await (await fetch(url)).blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/** A picture cannot use the fonts of the page, so it brings those along that its letters need. */
async function fontsFor(svg: Element): Promise<string> {
  const family = getComputedStyle(svg).fontFamily.split(',')[0].replace(/["']/g, '').trim()
  const codes = [...new Set(svg.textContent ?? '')].map((letter) => letter.codePointAt(0)!)
  const faces = [...document.styleSheets].flatMap((sheet) =>
    [...sheet.cssRules].filter((r) => r instanceof CSSFontFaceRule).filter((r) => {
      const get = (name: string) => r.style.getPropertyValue(name)
      return get('font-family').replace(/["']/g, '') === family && codes.some((code) => covers(get('unicode-range'), code))
    }).map(async (r) => {
      const url = /url\("?([^")]+)"?\)/.exec(r.style.getPropertyValue('src'))![1]
      const data = await asData(new URL(url, sheet.href ?? location.href).href)
      return `@font-face{font-family:"${family}";font-weight:${r.style.getPropertyValue('font-weight')};src:url(${data})}`
    }))
  return (await Promise.all(faces)).join('')
}

/** Turns a drawing on the page into a PNG file. */
export async function toPicture(svg: SVGSVGElement): Promise<Blob> {
  const { width, height } = svg.viewBox.baseVal
  const zoom = LONG / Math.max(width, height)
  const [w, h] = [Math.round(width * zoom), Math.round(height * zoom)]
  const copy = plain(svg)!
  copy.setAttribute('width', String(w))
  copy.setAttribute('height', String(h))
  const styles = document.createElementNS(copy.namespaceURI, 'style')
  // A picture works without its fonts too.
  styles.textContent = await fontsFor(svg).catch(() => '')
  // The colours and shades that all drawings share.
  const paints = plain(document.getElementById('shade')!.closest('defs')!)!
  copy.prepend(styles, paints)

  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(image, 0, 0, w, h)
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png'))
}

export function save(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
