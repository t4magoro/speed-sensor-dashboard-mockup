export const navigationGroups = [
  { label: 'Pemantauan', pages: [['ringkasan', 'Ringkasan'], ['titik', 'Titik pantau'], ['log', 'Log kendaraan'], ['statistik', 'Statistik']] },
  { label: 'Tinjauan', pages: [['pelanggaran', 'Pelanggaran'], ['cari-plat', 'Cari plat'], ['berulang', 'Pelanggar berulang'], ['laporan', 'Laporan']] },
  { label: 'Pengaturan', pages: [['papan', 'Pengaturan papan'], ['pengaturan', 'Pengaturan titik'], ['pengguna', 'Pengguna dan akses'], ['retensi', 'Retensi data'], ['audit', 'Riwayat perubahan']] },
] as const

export function moduleTitle(module: string, detail?: string) {
  if (detail) return { titik: 'Detail titik', log: 'Detail deteksi', pelanggaran: 'Detail pelanggaran' }[module] ?? 'Detail'
  return navigationGroups.flatMap(group => [...group.pages]).find(([id]) => module === id)?.[1] ?? 'Halaman tidak ditemukan'
}
