import { PDFDocument } from 'pdf-lib'
import { getDocument } from './client'
import type { PostaConfig } from './config'

/**
 * Label PDFs in the formats a packing table uses.
 *
 *   a5  one label per A5 page (half of A4, common sticker sheets) — default
 *   a6  Pošta's own size (292 × 413 pt)
 *   a4  four A6 labels on an A4 sheet (Pošta's PaperSize "A4")
 *
 * The REST service has no A5 (Pošta, 2026-11-10): A5 is the A6 label laid onto
 * an A5 page here, scaled proportionally (never stretched) with a small margin —
 * which Pošta confirmed is fine as long as the barcodes stay sharp. The page stays
 * vector, so they do. (Pošta also offers ZPL 100 × 150 mm for thermal printers;
 * not implemented.)
 */

export type LabelFormat = 'a5' | 'a6' | 'a4'
export const LABEL_FORMATS: LabelFormat[] = ['a5', 'a6', 'a4']

/** `v` if it is a known format, else `fallback`. */
export const labelFormat = (v: unknown, fallback: LabelFormat = 'a5'): LabelFormat =>
  v === 'a6' || v === 'a4' || v === 'a5' ? v : fallback

const A5: [number, number] = [419.53, 595.28]

/** Lay every page of `pdf` onto its own A5 page, scaled to fit inside `marginMm`. */
export async function toA5(pdf: Buffer | Uint8Array, marginMm = 3): Promise<Buffer> {
  const src = await PDFDocument.load(pdf)
  const out = await PDFDocument.create()
  /**
   * Safeguard: should Pošta ever send a single label on its A4 sheet (four A6
   * slots), take the top-left A6 slot rather than shrinking the whole sheet.
   */
  const pages = await Promise.all(
    src.getPages().map((p) => {
      const { width, height } = p.getSize()
      const a4 = Math.min(width, height) > 560 && Math.max(width, height) > 800
      return a4
        ? out.embedPage(p, { left: 0, bottom: height / 2, right: width / 2, top: height })
        : out.embedPage(p)
    }),
  )
  const m = (Math.max(0, Number(marginMm) || 0) * 72) / 25.4
  for (const ep of pages) {
    const page = out.addPage(A5)
    const s = Math.min((A5[0] - 2 * m) / ep.width, (A5[1] - 2 * m) / ep.height)
    const w = ep.width * s
    const h = ep.height * s
    page.drawPage(ep, { x: (A5[0] - w) / 2, y: (A5[1] - h) / 2, width: w, height: h })
  }
  return Buffer.from(await out.save())
}

/** Labels for one or more parcel numbers of the same submission (guid). `format` defaults to `cfg.labelFormat`. */
export async function labelPdf(cfg: PostaConfig, guid: string, numbers: string[], format?: LabelFormat): Promise<Buffer> {
  const f = labelFormat(format, cfg.labelFormat || 'a5')
  const data = numbers.join(';')
  if (f === 'a4') return getDocument(cfg, guid, data, { paperSize: 'A4' })
  if (f === 'a6') return getDocument(cfg, guid, data, { paperSize: null })
  return toA5(await getDocument(cfg, guid, data, { paperSize: null }), cfg.a5MarginMm ?? 3)
}
