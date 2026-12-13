import { Resvg } from '@resvg/resvg-js'
import pngToIco from 'png-to-ico'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
function icon(size: number, mono = false) {
  const rings = [0, 60, 120]
    .map(
      (d) =>
        `<ellipse cx="256" cy="256" rx="${mono ? 232 : 190}" ry="75" fill="none" stroke="${mono ? 'black' : 'white'}" stroke-width="${mono ? 30 : 16}" transform="rotate(${d - 12} 256 256)"/>`
    )
    .join('')
  const src = `<svg viewBox="0 0 512 512" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#47b1ff"/><stop offset="1" stop-color="#4b40dd"/></linearGradient></defs>${mono ? '' : '<rect width="512" height="512" rx="120" fill="url(#g)"/>'}${rings}<circle cx="256" cy="256" r="36" fill="${mono ? 'black' : 'white'}"/></svg>`
  return new Resvg(src).render().asPng()
}
mkdirSync('.cache/icon.iconset', { recursive: true })
for (const size of [16, 32, 128, 256, 512])
  for (const scale of [1, 2])
    writeFileSync(
      `.cache/icon.iconset/icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`,
      icon(size * scale)
    )
writeFileSync(
  'build/icon.ico',
  await pngToIco([16, 32, 128, 256].map((n) => readFileSync(`.cache/icon.iconset/icon_${n}x${n}.png`)))
)
if (process.platform === 'darwin')
  execFileSync('iconutil', ['-c', 'icns', '.cache/icon.iconset', '-o', 'build/icon.icns'])
writeFileSync('resources/tray/tray.png', icon(32))
writeFileSync('resources/tray/trayTemplate.png', icon(18, true))
writeFileSync('resources/tray/trayTemplate@2x.png', icon(36, true))
