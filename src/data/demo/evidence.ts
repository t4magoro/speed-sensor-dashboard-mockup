import brio from '@/assets/evidence/brio.jpg'
import brv from '@/assets/evidence/brv.jpg'
import byd from '@/assets/evidence/byd.jpg'
import calya from '@/assets/evidence/calya.jpg'
import granMax from '@/assets/evidence/gran-max.jpg'
import mobilio from '@/assets/evidence/mobilio.jpg'
import triton from '@/assets/evidence/triton.jpg'
import xpander from '@/assets/evidence/xpander.jpg'
import type { Violation } from '@/domain/model'

type License = 'CC BY 4.0' | 'CC BY-SA 4.0'

export type EvidencePhoto = {
  src: string
  ratio: number
  plate: { x: number; y: number; width: number; height: number; clipPath: string; tilt: number }
  credit: string
  sourceUrl: string
  license: License
  licenseUrl: string
}

function photograph(src: string, file: string, credit: string, license: License, height: number,
  bounds: [x: number, y: number, width: number, height: number], clipPath: string, tilt: number): EvidencePhoto {
  const width = 960
  const [x, y, plateWidth, plateHeight] = bounds
  return {
    src, ratio: width / height, credit, license,
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(' ', '_'))}`,
    licenseUrl: license === 'CC BY 4.0' ? 'https://creativecommons.org/licenses/by/4.0/' : 'https://creativecommons.org/licenses/by-sa/4.0/',
    plate: { x: 100 * x / width, y: 100 * y / height, width: 100 * plateWidth / width, height: 100 * plateHeight / height, clipPath, tilt },
  }
}

const photos = {
  mobilio: photograph(mobilio, '2016 Honda Mobilio 1.5 E CVT Prestige (front), Sawah Besar, Central Jakarta.jpg', 'Alex Neman', 'CC BY-SA 4.0', 618,
    [791, 404, 129, 102], 'polygon(2% 41%, 96% 1%, 100% 58%, 1% 99%)', -17),
  xpander: photograph(xpander, '2019 Mitsubishi Xpander Ultimate, East Surabaya.jpg', 'Alex Neman', 'CC BY-SA 4.0', 540,
    [634, 239, 100, 62], 'polygon(1% 21%, 87% 0%, 100% 76%, 11% 99%)', -9),
  'gran-max': photograph(granMax, '2021 Daihatsu Gran Max 1.5 van (S402RV).jpg', 'Haysnawri10', 'CC BY 4.0', 579,
    [728, 383, 89, 77], 'polygon(0% 43%, 88% 0%, 100% 56%, 5% 100%)', -22),
  brio: photograph(brio, '2023 Honda Brio RS.jpg', 'Haysnawri10', 'CC BY-SA 4.0', 667,
    [616, 393, 143, 89], 'polygon(3% 28%, 92% 1%, 99% 68%, 9% 100%)', -12),
  triton: photograph(triton, '2023 Mitsubishi Triton 2.4 GLX 4x2 single cab.jpg', 'Haysnawri10', 'CC BY-SA 4.0', 640,
    [154, 369, 117, 62], 'polygon(2% 1%, 96% 32%, 99% 98%, 1% 72%)', 9),
  byd: photograph(byd, '2024 BYD Atto 3 (SC2E) in South Tangerang looking from front.jpg', 'VulcanSphere', 'CC BY 4.0', 540,
    [619, 333, 120, 86], 'polygon(4% 39%, 98% 1%, 94% 62%, 0% 100%)', -16),
  calya: photograph(calya, '2016 Toyota Calya G (front), Candikuning.jpg', 'Alex Neman', 'CC BY-SA 4.0', 707,
    [686, 441, 165, 100], 'polygon(3% 36%, 97% 0%, 98% 62%, 0% 100%)', -12),
  brv: photograph(brv, '2022 Honda BR-V Prestige (front), Gunung Sahari, Kemayoran, Central Jakarta.jpg', 'Alex Neman', 'CC BY-SA 4.0', 720,
    [207, 365, 89, 60], 'polygon(1% 0%, 98% 40%, 99% 100%, 6% 72%)', 16),
} satisfies Record<string, EvidencePhoto>

const photoIds = Object.keys(photos) as (keyof typeof photos)[]

export function evidencePhotoId(reference: string): keyof typeof photos {
  if (reference === 'ZZ 2041 HS') return 'triton'
  let hash = 0
  for (const character of reference) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0
  return photoIds[hash % photoIds.length]
}

export function evidencePhoto(entry: Pick<Violation, 'id' | 'photo' | 'photoPlate'>): EvidencePhoto {
  const photo = entry.photo && Object.hasOwn(photos, entry.photo) ? entry.photo as keyof typeof photos : evidencePhotoId(entry.photoPlate || entry.id)
  return photos[photo]
}
