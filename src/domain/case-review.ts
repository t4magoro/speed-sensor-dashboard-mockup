import { normalizePlate, plateKey, type User, type Violation } from './model'

export interface ReviewCommand {
  type: 'review'
  id: string
  status: Violation['status']
  plate?: string
  note?: string
}

export function updateReview(entry: Violation, command: ReviewCommand, actor: User, time: string) {
  const note = command.note?.trim() ?? ''
  if (note.length > 300) throw new Error('Gunakan maksimal 300 karakter untuk catatan.')

  const previous = entry.status
  const next = command.status
  const starting = previous === 'Baru' && next === 'Ditinjau'
  const reopening = (previous === 'Ditandai' || previous === 'Diabaikan') && next === 'Ditinjau'
  const saving = previous === 'Ditinjau' && ['Ditinjau', 'Ditandai', 'Diabaikan'].includes(next)
  if (!starting && !reopening && !saving) throw new Error('Mulai tinjau atau buka kembali kasus sebelum menyimpan hasil.')
  if (reopening && !note) throw new Error('Isi alasan sebelum membuka kembali kasus.')

  const previousReference = entry.verifiedPlate || entry.originalPlate
  const previousPlate = entry.plateUnreadable ? '' : previousReference
  const previousDisplay = entry.plateUnreadable ? 'plat tidak terbaca' : previousPlate || 'plat belum diverifikasi'
  let verifiedPlate = entry.verifiedPlate
  let unreadable = entry.plateUnreadable ?? false
  if (saving && command.plate !== undefined) {
    verifiedPlate = normalizePlate(command.plate)
    if (verifiedPlate && !/^[A-Z0-9 ]{4,16}$/.test(verifiedPlate)) {
      throw new Error('Gunakan 4–16 huruf, angka, atau spasi untuk plat.')
    }
    unreadable = !verifiedPlate
    const correcting = previousReference && (verifiedPlate || entry.verifiedPlate)
      && plateKey(verifiedPlate) !== plateKey(previousReference)
    if (correcting && !note) throw new Error('Isi catatan untuk koreksi plat.')
  }
  if (saving && next !== 'Ditinjau' && !note) throw new Error('Isi catatan untuk keputusan akhir.')

  const nextPlate = verifiedPlate || (unreadable ? '' : entry.originalPlate)
  const nextDisplay = unreadable ? 'plat tidak terbaca' : nextPlate || 'plat belum diverifikasi'
  entry.status = next
  entry.verifiedPlate = verifiedPlate
  entry.plateUnreadable = unreadable
  if (entry.evidence === 'available' || entry.evidence === 'unreadable') {
    entry.evidence = unreadable ? 'unreadable' : 'available'
  }
  entry.audit.push({
    time, actor: actor.name, note,
    before: `${previous} · ${previousDisplay}`, after: `${next} · ${nextDisplay}`,
    beforePlate: previousPlate, afterPlate: nextPlate,
  })

  if (starting) return `Tinjauan ${entry.id} dimulai.`
  if (reopening) return `Kasus ${entry.id} dibuka kembali.`
  return `Tinjauan ${entry.id} disimpan.`
}
