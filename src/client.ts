import { gunzipSync } from 'node:zlib'
import type { PostaConfig } from './config'
import { CODE_TEXT, PostaError } from './errors'

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Pošta Slovenije eSpremnica.Provider WebApi (REST), "Navodila za uporabo
 * spletnega servisa REST" v1.4 (2024).
 *
 * One shipment = R_GetGuid → C_PostData → R_GetStatus (poll until processed;
 * that hands back the sprejemna / tracking number) → R_GetDocument (the A6
 * paketna spremnica as a base64 PDF). D_PostDeleteParcel storno-s a parcel.
 * R_GetDocument with a date ("2026-11-10") returns the "popis oddanih pošiljk"
 * for that day.
 *
 * The same Basic-auth pair works on test and production; the komitent/pogodba
 * ids differ — production ones are issued after Pošta approves the test
 * submissions.
 */

/**
 * The service answers either plain JSON (with `Accept-Encoding: identity`) or
 * base64( 4-byte length + gzip( UTF-16LE JSON ) ) — the C# sample decodes with
 * Encoding.Unicode. Both are handled, and UTF-8 too in case that changes.
 */
export function decodeBody(raw: string): any {
  const text = raw.trim()
  if (text.startsWith('{') || text.startsWith('[')) return JSON.parse(text)
  let inner = text
  if (inner.startsWith('"')) inner = JSON.parse(inner)
  const buf = Buffer.from(inner, 'base64')
  const out = gunzipSync(buf.subarray(4))
  const utf16 = out.length > 1 && out[1] === 0
  return JSON.parse((utf16 ? out.toString('utf16le') : out.toString('utf8')).replace(/^﻿/, ''))
}

/** Field names come back PascalCase in the docs, camelCase in some samples. */
export const pick = (o: any, name: string) =>
  o == null ? undefined : (o[name] ?? o[name.charAt(0).toLowerCase() + name.slice(1)])

/** One raw call to the service. Returns ProviderResponse.Value, throws PostaError on anything but Code 200. */
export async function call(cfg: PostaConfig, route: string, body: Record<string, unknown>): Promise<any> {
  const doFetch = cfg.fetch ?? fetch
  let res: Response
  try {
    res = await doFetch(cfg.baseUrl + route, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Encoding': 'identity',
        Authorization: `Basic ${Buffer.from(`${cfg.user}:${cfg.pass}`).toString('base64')}`,
      },
      body: JSON.stringify({ Authentication: cfg.auth, Route: null, ...body }),
      signal: AbortSignal.timeout(cfg.timeoutMs || 30_000),
    })
  } catch (err) {
    const cause = (err as any)?.cause
    const why = [(err as Error)?.message ?? String(err), cause?.code || cause?.message].filter(Boolean).join(': ')
    throw new PostaError(`Pošta ${route}: povezava ni uspela (${why})`)
  }
  const raw = await res.text()
  if (!res.ok && !raw) throw new PostaError(`Pošta ${route}: HTTP ${res.status}`, res.status)
  let json: any
  try {
    json = decodeBody(raw)
  } catch {
    throw new PostaError(`Pošta ${route}: nerazumljiv odgovor (HTTP ${res.status}) ${raw.slice(0, 200)}`, res.status)
  }
  const code = Number(pick(json, 'Code'))
  const value = pick(json, 'Value')
  if (code !== 200) {
    const msg = typeof value === 'string' && value ? value : CODE_TEXT[code] || 'napaka'
    throw new PostaError(`Pošta ${route}: ${code} ${msg}`, code)
  }
  return value
}

/** A fresh submission token. Every submission (C_PostData) needs its own. */
export async function getGuid(cfg: PostaConfig): Promise<string> {
  const v = await call(cfg, 'eOddaja/R_GetGuid', { Data: '', DataType: 4 })
  if (!v) throw new PostaError('Pošta ni vrnila žetona (GUID).')
  return String(v)
}

/** Data is the eOddajaData list serialised as a JSON string (DataType 4), as in Pošta's own example. */
export async function postData(cfg: PostaConfig, guid: string, records: unknown[]) {
  return call(cfg, 'eOddaja/C_PostData', { Guid: guid, Data: JSON.stringify(records), DataType: 4 })
}

export type ProcessStatus = {
  /** 0 InTransmission, 1 Transmited, 2 InProgress, 3 OK, 4 errors, 5 invalid input, 6 no data, 7 CN23 errors. */
  resultCode: number
  /** Number of the popis oddanih pošiljk. */
  processNumber?: number
  errors: { row?: number; sl?: string; en?: string }[]
  parcels: { recordNumber: number; parcelNumber: string; comment?: string }[]
}

/** Result codes that mean "Pošta has not finished processing yet". */
export const PENDING_CODES = [0, 1, 2, 8]

export async function getStatus(cfg: PostaConfig, guid: string): Promise<ProcessStatus> {
  let v = await call(cfg, 'eOddaja/R_GetStatus', { Guid: guid, DataType: 4 })
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      /* leave */
    }
  }
  const errors = (pick(v, 'Errors') ?? []) as any[]
  const parcels = (pick(v, 'ParcelsNumbers') ?? []) as any[]
  return {
    resultCode: Number(pick(v, 'ResultCode')),
    processNumber: pick(v, 'ProcessNumber'),
    errors: errors.map((e) => ({ row: pick(e, 'RowNumber'), sl: pick(e, 'Description'), en: pick(e, 'DescriptionEN') })),
    parcels: parcels.map((p) => ({
      recordNumber: Number(pick(p, 'RecordNumber')),
      parcelNumber: String(pick(p, 'ParcelNumber') ?? ''),
      comment: pick(p, 'Comment'),
    })),
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Poll R_GetStatus (first after ~3 s, as the docs ask) until the data is processed or `maxMs` passes. */
export async function waitForStatus(
  cfg: PostaConfig,
  guid: string,
  maxMs = 30_000,
  timing: { firstMs?: number; everyMs?: number } = {},
): Promise<ProcessStatus> {
  const started = Date.now()
  let last: ProcessStatus = { resultCode: 0, errors: [], parcels: [] }
  await sleep(timing.firstMs ?? 3000)
  while (Date.now() - started < maxMs) {
    try {
      last = await getStatus(cfg, guid)
      if (!PENDING_CODES.includes(last.resultCode)) return last
    } catch (err) {
      if (!(err instanceof PostaError && err.code === 600)) throw err
    }
    await sleep(timing.everyMs ?? 4000)
  }
  return last
}

/**
 * A PDF from R_GetDocument: one or more parcel numbers joined by ";" (labels),
 * "" (the popis for the guid) or "YYYY-MM-DD" (the day's popis). `a4` puts up
 * to four A6 labels on one A4 sheet.
 */
export async function getDocument(
  cfg: PostaConfig,
  guid: string,
  data: string,
  opts: { a4?: boolean; paperSize?: string | null } = {},
): Promise<Buffer> {
  const v = await call(cfg, 'eOddaja/R_GetDocument', {
    Guid: guid,
    Data: data,
    DataType: 4,
    PaperSize: opts.paperSize !== undefined ? opts.paperSize : opts.a4 ? 'A4' : null,
  })
  const b64 = typeof v === 'string' ? v : Array.isArray(v) ? Buffer.from(v).toString('base64') : ''
  if (!b64) throw new PostaError('Pošta ni vrnila dokumenta (prazen odgovor).', 560)
  const pdf = Buffer.from(b64, 'base64')
  if (pdf.subarray(0, 4).toString() !== '%PDF') throw new PostaError('Pošta je vrnila dokument, ki ni PDF.')
  return pdf
}

/** Storno of a parcel's e-data (D_PostDeleteParcel). Allowed only after it was submitted successfully. */
export async function deleteParcel(cfg: PostaConfig, guid: string, parcelNumber: string) {
  return call(cfg, 'eOddaja/D_PostDeleteParcel', { Guid: guid, Data: parcelNumber, DataType: 4 })
}

/**
 * Popis oddanih pošiljk. Pošta ties the popis to a submission: pass the GUID of
 * one of that day's submissions (a fresh GUID answers 560 NoData); with a date
 * the popis lists the whole day.
 *
 * The REST guide shows Data "" (whole submission) or a date; the test server
 * answered Data "" with 412 InvalidArguments (2026-11-10), so the documented
 * variants are tried in turn and the first PDF wins.
 */
export async function getPopis(cfg: PostaConfig, guid: string, date?: string): Promise<Buffer> {
  const day = date || new Date().toISOString().slice(0, 10)
  const tries: { data: string | null; paperSize: string | null }[] = [
    { data: '', paperSize: 'A4' },
    { data: day, paperSize: null },
    { data: day, paperSize: 'A4' },
    { data: null, paperSize: null },
    { data: '', paperSize: null },
  ]
  const errors: string[] = []
  for (const t of tries) {
    try {
      return await getDocument(cfg, guid, t.data as string, { paperSize: t.paperSize })
    } catch (err) {
      errors.push(`Data=${JSON.stringify(t.data)} PaperSize=${t.paperSize ?? 'null'}: ${(err as Error).message}`)
    }
  }
  throw new PostaError(`Popisa ni bilo mogoče dobiti. ${errors.join(' | ')}`)
}
