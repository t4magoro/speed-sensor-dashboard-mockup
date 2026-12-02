import { Workbook } from 'exceljs'
import { describe, expect, it } from 'vitest'
import { buildExportPdf, buildExportWorkbook, type ExportDocument } from './document'

const document: ExportDocument = {
  filename: 'laporan-kecepatan-2026-11-23',
  title: 'Laporan kecepatan mingguan',
  metadata: [['Titik', 'P01 · Gerbang Utama'], ['Periode (WIB)', '2026-11-23 s.d. 2026-11-29']],
  tables: [
    { title: 'Ringkasan per titik', headers: ['Titik', 'Kendaraan', 'Rata-rata (km/j)'], rows: [['P01', 123, 24.75]] },
    { title: 'Tren harian', headers: ['Tanggal', 'Di atas batas (%)'], rows: [['2026-11-24', 37.5], ['2026-11-25', null]] },
  ],
}

describe('report downloads', () => {
  it('writes every table and its filter context to a real workbook with numeric cells', async () => {
    const workbook = new Workbook()
    await workbook.xlsx.load(await buildExportWorkbook(document))

    const summary = workbook.getWorksheet('Ringkasan per titik')!
    expect(summary.getRow(1).values).toEqual([undefined, 'Titik', 'Kendaraan', 'Rata-rata (km/j)'])
    expect(summary.getCell('B2').value).toBe(123)
    expect(summary.getCell('C2').value).toBe(24.75)
    expect(summary.views[0].state).toBe('frozen')
    expect(workbook.getWorksheet('Tren harian')?.getCell('B3').value).toBeNull()
    expect(workbook.getWorksheet('Info ekspor')?.getCell('B3').value).toBe('P01 · Gerbang Utama')
  })

  it('writes a paginated PDF for a table longer than a printed page', async () => {
    const bytes = await buildExportPdf({
      ...document,
      tables: [{
        title: 'Rekaman kendaraan',
        headers: ['Deteksi', 'Kecepatan (km/j)'],
        rows: Array.from({ length: 150 }, (_, position) => [`DET-${position + 1}`, position]),
      }],
    })
    const pdf = new TextDecoder().decode(bytes)

    expect(pdf).toMatch(/^%PDF-\d\.\d/)
    expect(pdf.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1)
    expect(pdf).toContain('/Title (Laporan kecepatan mingguan)')
    expect(pdf.trimEnd()).toMatch(/%%EOF$/)
  })
})
