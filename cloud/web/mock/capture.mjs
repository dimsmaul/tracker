const sizes = { desktop: { width: 1440, height: 900 }, laptop: { width: 1024, height: 768 }, mobile: { width: 390, height: 844 } }

function lowContrast() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const paint = canvas.getContext('2d', { willReadFrequently: true })
  const read = (colors) => {
    paint.clearRect(0, 0, 1, 1)
    for (const color of ['#fff', ...colors]) {
      paint.fillStyle = color
      paint.fillRect(0, 0, 1, 1)
    }
    return [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }
  const light = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const scope = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].at(-1) ?? document.body
  const found = []
  for (const element of scope.querySelectorAll('*')) {
    const own = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim())
    const field = element.matches('input,select,textarea')
    if ((!own && !field) || element.closest('[disabled],.sr-only,option,style') || !element.getClientRects().length) continue
    const layers = []
    for (let node = element; node instanceof Element; node = node.parentElement) {
      layers.unshift(getComputedStyle(node).backgroundColor)
    }
    const style = getComputedStyle(element)
    const color = element instanceof SVGElement ? style.fill : style.color
    const a = light(read(layers))
    const b = light(read([...layers, color]))
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    if (ratio < 4.5) found.push(`${ratio.toFixed(2)} "${element.textContent.trim().slice(0, 40) || element.tagName}"`)
  }
  return [...new Set(found)].slice(0, 8)
}

export function capture(page, out, problems) {
  return async function shot(name, { mobile = true, mask } = {}) {
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const [size, viewport] of Object.entries(sizes)) {
        if (size !== 'desktop' && !mobile) continue
        await page.setViewportSize(viewport)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(400)
        const label = `${name}-${size}${scheme === 'dark' ? '-dark' : ''}`
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (wide > 0) problems.push(`${label}: ${wide}px horizontal overflow`)
        if (size !== 'mobile') {
          const clipped = await page.evaluate(() =>
            [...document.querySelectorAll('[data-slot=table-container],[data-slot=card-header]')]
              .filter((box) => box.scrollWidth > box.clientWidth + 1)
              .map((box) => `${box.dataset.slot} ${box.scrollWidth - box.clientWidth}px`),
          )
          if (clipped.length) problems.push(`${label}: clipped ${clipped.join(', ')}`)
        }
        if (size === 'desktop') {
          for (const item of await page.evaluate(lowContrast)) problems.push(`${label}: low contrast ${item}`)
        }
        await page.screenshot({ path: `${out}${label}.png`, mask })
      }
      await page.setViewportSize(sizes.desktop)
    }
    await page.emulateMedia({ colorScheme: 'light' })
  }
}
