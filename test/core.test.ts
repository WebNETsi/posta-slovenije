import { PDFDocument } from 'pdf-lib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildRecord,
  cancelShipment,
  configFromEnv,
  createConfig,
  createShipment,
  decodeBody,
  getDocument,
  getPopis,
  getStatus,
  interpretStatus,
  labelFormat,
  labelPdf,
  normalisePhone,
  PostaError,
  PostaValidationError,
  PRODUCTION_API_URL,
  refreshShipment,
  suggestParcelType,
  TEST_API_URL,
  toA5,
  trackingUrl,
  validateShipment,
  type ShipmentInput,
} from '../src'
import { cases } from './fixtures/cases'
import golden from './fixtures/golden.json'
import { compressed, fakePosta, okStatus } from './helpers'

const input = cases[1].input as ShipmentInput

async function pdfOf(width: number, height: number, pages = 1): Promise<Buffer> {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) doc.addPage([width, height]).drawText(`label ${i + 1}`, { x: 20, y: height - 40 })
  return Buffer.from(await doc.save())
}

describe('parity with the original in-house implementation', () => {
  it('builds byte-identical records and the same validation messages', () => {
    for (const [i, c] of cases.entries()) {
      const g = (golden as any).out[i]
      expect(g.label).toBe(c.label)
      expect(buildRecord(c.input as ShipmentInput, { codIban: 'SI56000000000000000' })).toEqual(g.record)
      expect(validateShipment(c.input as ShipmentInput)).toEqual(g.problems)
    }
  })

  it('suggests parcel types, normalises phones and builds the tracking link the same way', () => {
    const m = (golden as any).misc
    const suggest = [[100, 'SI'], [500, 'SI'], [501, 'SI'], [31500, 'SI'], [31501, 'SI'], [900, 'HR'], [900, null]] as const
    expect(suggest.map(([g, c]) => suggestParcelType(g, c))).toEqual(m.suggest)
    const phones = [['+386 41 123 456', 'SI'], ['00386 41 123456', 'SI'], ['041/123-456', 'SI'], ['+385 91 1234 567', 'HR']] as const
    expect(phones.map(([p, c]) => normalisePhone(p, c))).toEqual(m.phones)
    expect(trackingUrl('CE123456789SI')).toBe(m.tracking)
  })
})

describe('config', () => {
  it('returns null until the four required variables are set', () => {
    expect(configFromEnv({})).toBeNull()
    expect(configFromEnv({ POSTA_USER: 'u', POSTA_PASS: 'p', POSTA_KOMITENT_ID: '1' })).toBeNull()
  })

  it('defaults to the test server and reads every option', () => {
    const base = { POSTA_USER: 'u', POSTA_PASS: 'p', POSTA_KOMITENT_ID: '11', POSTA_POGODBA_ID: '22' }
    const t = configFromEnv(base)!
    expect(t).toMatchObject({ test: true, baseUrl: TEST_API_URL, codCode: 'ODKBN', codIban: '', intlParcelType: 107, labelFormat: 'a5', a5MarginMm: 3 })
    expect(t.auth).toEqual({ KomitentId: 11, PogodbaId: 22, PodruznicaId: 0, PostaId: '7773' })
    const p = configFromEnv({
      ...base, POSTA_ENV: 'production', POSTA_PODRUZNICA_ID: '3', POSTA_POSTA_ID: '1002', POSTA_COD_CODE: 'odk',
      POSTA_COD_IBAN: 'SI56X', POSTA_INTL_PARCEL_TYPE: '110', POSTA_LABEL_FORMAT: 'a6', POSTA_A5_MARGIN_MM: '0',
    })!
    expect(p).toMatchObject({ test: false, baseUrl: PRODUCTION_API_URL, codCode: 'ODK', codIban: 'SI56X', intlParcelType: 110, labelFormat: 'a6', a5MarginMm: 0 })
    expect(p.auth).toEqual({ KomitentId: 11, PogodbaId: 22, PodruznicaId: 3, PostaId: '1002' })
  })

  it('adds the trailing slash to a custom URL and rejects missing credentials', () => {
    expect(createConfig({ user: 'u', pass: 'p', komitentId: 1, pogodbaId: 2, apiUrl: 'https://x.test/api' }).baseUrl).toBe('https://x.test/api/')
    expect(() => createConfig({ user: '', pass: 'p', komitentId: 1, pogodbaId: 2 })).toThrow()
    expect(() => createConfig({ user: 'u', pass: 'p', komitentId: 0, pogodbaId: 2 })).toThrow()
  })
})

describe('decodeBody', () => {
  it('reads plain JSON, the compressed UTF-16 form and its quoted variant', () => {
    const v = { Code: 200, Value: 'čšž' }
    expect(decodeBody(JSON.stringify(v))).toEqual(v)
    expect(decodeBody(compressed(v))).toEqual(v)
    expect(decodeBody(JSON.stringify(compressed(v)))).toEqual(v)
  })
})

describe('validateShipment', () => {
  it('accepts a good shipment and answers in English on request', () => {
    expect(validateShipment(input)).toEqual([])
    const bad = { ...input, weightGrams: 0, addressee: { ...input.addressee, phone: '' } }
    expect(validateShipment(bad, 'en')).toEqual([
      'Enter the parcel weight (in grams).',
      'The addressee phone is missing (Pošta needs it for notifications and delivery).',
    ])
  })
})

describe('buildRecord', () => {
  it('uses ODK without a UPN block when configured so', () => {
    const r = buildRecord(input, { codCode: 'odk', codIban: 'SI56X', recordNumber: 4 })
    expect(r.recordNumber).toBe(4)
    expect(r.upn).toBeNull()
    expect(r.parcels[0].additionalServices).toContainEqual({ code: 'ODK', amount: 24.9 })
  })
})

describe('client', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('createShipment: guid → post → status, with auth on every call', async () => {
    const { cfg, calls } = fakePosta((route) => {
      if (route === 'eOddaja/R_GetGuid') return 'GUID-1'
      if (route === 'eOddaja/C_PostData') return true
      if (route === 'eOddaja/R_GetStatus') return okStatus(['CE000000001SI'])
    })
    const submitted = vi.fn()
    const p = createShipment(cfg, input, { onSubmitted: submitted })
    await vi.advanceTimersByTimeAsync(3100)
    const r = await p
    expect(r).toMatchObject({
      guid: 'GUID-1', state: 'ok', trackingNumber: 'CE000000001SI', processNumber: 9001,
      trackingUrl: 'https://moja.posta.si/tracking?trackingNumber=CE000000001SI',
    })
    expect(submitted).toHaveBeenCalledWith('GUID-1')
    expect(calls.map((c) => c.route)).toEqual(['eOddaja/R_GetGuid', 'eOddaja/C_PostData', 'eOddaja/R_GetStatus'])
    expect(calls[0].headers.Authorization).toBe(`Basic ${Buffer.from('u:p').toString('base64')}`)
    expect(calls[1].body.Authentication).toEqual({ KomitentId: 111, PogodbaId: 222, PodruznicaId: 0, PostaId: '7773' })
    expect(calls[1].body.Guid).toBe('GUID-1')
    const records = JSON.parse(calls[1].body.Data)
    expect(records).toHaveLength(1)
    expect(records[0].upn.UPNiban).toBe('SI56000000000000000')
  })

  it('createShipment: several parcels go in one submission with rising record numbers', async () => {
    const { cfg, calls } = fakePosta((route) =>
      route === 'eOddaja/R_GetGuid' ? 'G' : route === 'eOddaja/R_GetStatus' ? okStatus(['A1', 'A2', 'A3']) : true,
    )
    const midi = { ...(cases[3].input as ShipmentInput), services: ['D+1'] }
    const p = createShipment(cfg, [midi, midi, { ...midi, codAmount: 245.7 }])
    await vi.advanceTimersByTimeAsync(3100)
    const r = await p
    expect(r.parcels.map((x) => x.trackingNumber)).toEqual(['A1', 'A2', 'A3'])
    expect(JSON.parse(calls[1].body.Data).map((x: any) => x.recordNumber)).toEqual([1, 2, 3])
  })

  it('createShipment: local problems never reach Pošta', async () => {
    const { cfg, calls } = fakePosta(() => 'x')
    const err = await createShipment(cfg, cases[6].input as ShipmentInput).catch((e) => e)
    expect(err).toBeInstanceOf(PostaValidationError)
    expect(err.problems.length).toBeGreaterThan(2)
    expect(calls).toHaveLength(0)
  })

  it('keeps polling while Pošta is processing or says TryAgain, then reports `processing`', async () => {
    let n = 0
    const { cfg } = fakePosta((route) => {
      if (route === 'eOddaja/R_GetGuid') return 'G'
      if (route === 'eOddaja/C_PostData') return true
      n++
      if (n === 1) throw { code: 600 }
      return { ResultCode: 2, Errors: [], ParcelsNumbers: [] }
    })
    const p = createShipment(cfg, input, { waitMs: 12_000 })
    await vi.advanceTimersByTimeAsync(20_000)
    const r = await p
    expect(r.state).toBe('processing')
    expect(n).toBeGreaterThanOrEqual(3)
  })

  it('refreshShipment turns refused data into state `error` with Pošta\'s own lines', async () => {
    const { cfg } = fakePosta(() => ({
      ResultCode: 5, Errors: [{ RowNumber: 1, Description: 'Napačna pošta', DescriptionEN: 'Wrong post' }], ParcelsNumbers: [],
    }))
    const p = refreshShipment(cfg, 'G')
    await vi.advanceTimersByTimeAsync(3100)
    expect(await p).toMatchObject({ state: 'error', error: 'Pošta je zavrnila podatke. Napačna pošta' })
    expect(interpretStatus('G', { resultCode: 4, errors: [{ en: 'Bad' }], parcels: [] }, 'en').error).toBe('Bad')
  })

  it('surfaces service errors as PostaError with the code', async () => {
    vi.useRealTimers()
    const { cfg } = fakePosta(() => {
      throw { code: 401 }
    })
    const err = await getStatus(cfg, 'G').catch((e) => e)
    expect(err).toBeInstanceOf(PostaError)
    expect(err.code).toBe(401)
    expect(err.message).toContain('401 Unauthorized')
  })

  it('wraps a failed connection', async () => {
    vi.useRealTimers()
    const cfg = createConfig({ user: 'u', pass: 'p', komitentId: 1, pogodbaId: 2, fetch: (async () => { throw new Error('ECONNRESET') }) as any })
    await expect(getStatus(cfg, 'G')).rejects.toThrow(/povezava ni uspela \(ECONNRESET\)/)
  })

  it('cancelShipment calls D_PostDeleteParcel with the number', async () => {
    vi.useRealTimers()
    const { cfg, calls } = fakePosta(() => true)
    await cancelShipment(cfg, 'G', 'CE1SI')
    expect(calls[0]).toMatchObject({ route: 'eOddaja/D_PostDeleteParcel', body: { Guid: 'G', Data: 'CE1SI' } })
  })
})

describe('documents', () => {
  it('getDocument rejects an empty answer and anything that is not a PDF', async () => {
    const empty = fakePosta(() => '')
    await expect(getDocument(empty.cfg, 'G', 'X')).rejects.toMatchObject({ code: 560 })
    const junk = fakePosta(() => Buffer.from('hello').toString('base64'))
    await expect(getDocument(junk.cfg, 'G', 'X')).rejects.toThrow(/ni PDF/)
  })

  it('labelPdf: a6 and a4 pass through, a5 is enlarged from A6 and stays one page per label', async () => {
    const a6 = await pdfOf(292, 413, 2)
    const { cfg, calls } = fakePosta(() => a6.toString('base64'))
    expect((await labelPdf(cfg, 'G', ['N1', 'N2'], 'a6')).equals(a6)).toBe(true)
    await labelPdf(cfg, 'G', ['N1', 'N2'], 'a4')
    expect(calls.map((c) => c.body.PaperSize)).toEqual([null, 'A4'])
    expect(calls[0].body.Data).toBe('N1;N2')

    const a5 = await PDFDocument.load(await labelPdf(cfg, 'G', ['N1', 'N2']))
    expect(a5.getPageCount()).toBe(2)
    const { width, height } = a5.getPage(0).getSize()
    expect([Math.round(width), Math.round(height)]).toEqual([420, 595])
  })

  it('toA5 takes the top-left slot of an A4 sheet', async () => {
    const out = await PDFDocument.load(await toA5(await pdfOf(595.28, 841.89), 0))
    expect(out.getPageCount()).toBe(1)
    expect(Math.round(out.getPage(0).getSize().width)).toBe(420)
  })

  it('labelFormat falls back for unknown values', () => {
    expect(labelFormat('a6')).toBe('a6')
    expect(labelFormat('zpl')).toBe('a5')
    expect(labelFormat(null, 'a4')).toBe('a4')
  })

  it('getPopis tries the documented variants until one returns a PDF', async () => {
    const pdf = await pdfOf(595, 842)
    let n = 0
    const { cfg, calls } = fakePosta(() => {
      if (++n < 2) throw { code: 412 }
      return pdf.toString('base64')
    })
    expect((await getPopis(cfg, 'G', '2026-11-10')).equals(pdf)).toBe(true)
    expect(calls.map((c) => [c.body.Data, c.body.PaperSize])).toEqual([['', 'A4'], ['2026-11-10', null]])
  })
})
