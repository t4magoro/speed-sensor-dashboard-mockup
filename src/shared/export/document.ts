import type { Workbook, Worksheet } from 'exceljs'

type ExportCell = string | number | null
type ExportTable = {
  title: string
  headers: readonly string[]
  rows: ReadonlyArray<readonly ExportCell[]>
}

export type ExportDocument = {
  filename: string
  title: string
  metadata?: ReadonlyArray<readonly [label: string, value: string]>
  tables: readonly ExportTable[]
}

export type ExportFormat = 'xlsx' | 'pdf'

const primary = '1C683E'
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })

function addTable(workbook: Workbook, { title, headers, rows }: ExportTable): Worksheet {
  const sheet = workbook.addWorksheet(title)
  const header = sheet.addRow([...headers])
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${primary}` } }
  header.height = 24

  rows.forEach((values, index) => {
    const row = sheet.addRow([...values])
    if (index % 2 === 1) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F6F1' } }
  })

  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.columns.forEach((column, index) => {
    const longest = rows.reduce((width, row) => Math.max(width, String(row[index] ?? '').length), headers[index]?.length ?? 0)
    column.width = Math.min(44, Math.max(14, longest + 4))
    column.alignment = { vertical: 'middle', wrapText: true }
  })
  return sheet
}

export async function buildExportWorkbook({ title, metadata = [], tables }: ExportDocument): Promise<ArrayBuffer> {
  const { Workbook } = await import('exceljs')
  const workbook = new Workbook()
  workbook.title = title
  workbook.creator = 'Speed Monitoring'

  tables.forEach(table => {
    const sheet = addTable(workbook, table)
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: table.headers.length } }
  })
  addTable(workbook, {
    title: 'Info ekspor',
    headers: ['Keterangan', 'Nilai'],
    rows: [['Judul', title], ...metadata, ['Sumber', 'Speed Monitoring / Data contoh']],
  })

  const content = await workbook.xlsx.writeBuffer()
  return new Uint8Array(content).slice().buffer
}

export async function buildExportPdf({ title, metadata = [], tables }: ExportDocument): Promise<ArrayBuffer> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const wide = tables.some(table => table.headers.length > 7)
  const pdf = new jsPDF({ orientation: wide ? 'landscape' : 'portrait', format: 'a4', compress: true, putOnlyUsedFonts: true })
  pdf.setProperties({ title, creator: 'Speed Monitoring' })
  const { width, height } = pdf.internal.pageSize
  const margin = 14
  const metadataLabelWidth = 36
  const sectionStart = 37
  let cursorY = sectionStart

  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor('#40564A')
  for (const [label, value] of metadata) {
    const labelLines: string[] = pdf.splitTextToSize(label, metadataLabelWidth - 4)
    const valueLines: string[] = pdf.splitTextToSize(value, width - margin * 2 - metadataLabelWidth)
    pdf.setFont('helvetica', 'bold').text(labelLines, margin, cursorY)
    pdf.setFont('helvetica', 'normal').text(valueLines, margin + metadataLabelWidth, cursorY)
    cursorY += Math.max(labelLines.length, valueLines.length) * 4.5
  }

  for (const table of tables) {
    cursorY += 6
    if (cursorY > height - 35) {
      pdf.addPage()
      cursorY = sectionStart
    }

    const numericColumns = Object.fromEntries(table.headers.flatMap((_, index) => {
      const value = table.rows.find(row => row[index] != null && row[index] !== '')?.[index]
      return typeof value === 'number' ? [[index, { halign: 'right' as const }]] : []
    }))
    autoTable(pdf, {
      startY: cursorY + 4,
      margin: { top: sectionStart + 4, right: margin, bottom: 17, left: margin },
      head: [[...table.headers]],
      body: table.rows.map(row => row.map(value => typeof value === 'number' ? numberFormat.format(value) : value ?? '')),
      theme: 'striped',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: { fontSize: wide ? 8 : 9, cellPadding: 2.5, textColor: [26, 43, 33] },
      headStyles: { fillColor: `#${primary}`, textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [240, 246, 241] },
      columnStyles: numericColumns,
      willDrawPage: ({ cursor }) => {
        pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor('#172A20')
        pdf.text(table.title, margin, (cursor?.y ?? sectionStart + 4) - 3)
      },
      didDrawPage: ({ cursor }) => { cursorY = cursor?.y ?? cursorY },
    })
  }

  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page)
    pdf.setDrawColor('#D3E2D6').setLineWidth(0.3)
    pdf.line(margin, 29, width - margin, 29)
    pdf.line(margin, height - 13, width - margin, height - 13)
    pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(`#${primary}`)
    pdf.text('Speed Monitoring / Data contoh', margin, 13)
    pdf.setFontSize(17).setTextColor('#172A20')
    pdf.text(title, margin, 23, { maxWidth: width - margin * 2 })
    pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor('#40564A')
    pdf.text(`Halaman ${page} / ${pages}`, width - margin, height - 7, { align: 'right' })
  }

  return pdf.output('arraybuffer')
}

export async function downloadExport(document: ExportDocument, format: ExportFormat) {
  const pdf = format === 'pdf'
  const content = pdf ? await buildExportPdf(document) : await buildExportWorkbook(document)
  const type = pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = window.document.createElement('a')
  link.href = url
  link.download = `${document.filename}.${format}`
  window.document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
