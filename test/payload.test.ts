import { PDFDocument } from 'pdf-lib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hasField, PANEL_COMPONENT, postaFields, postaPlugin, type PostaPluginOptions } from '../src/payload'
import { fakePosta, okStatus } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */

const mapOrder: PostaPluginOptions['mapOrder'] = ({ order }) => ({
  addressee: { name: order.name, street: 'Prešernova ulica 12', postalCode: '4000', post: 'Kranj', country: 'SI', phone: '041111222', email: order.email },
  weightGrams: 2400,
  codAmount: order.cod ? 59.9 : 0,
  payOnDelivery: Boolean(order.cod),
})

const baseConfig = (fields: any[] = [{ name: 'name', type: 'text' }], access?: any) =>
  ({ collections: [{ slug: 'orders', fields, ...(access ? { access } : {}) }, { slug: 'pages', fields: [] }] }) as any

/** A tiny in-memory Payload: enough for the endpoints. */
function harness(opts: Partial<PostaPluginOptions> & { posta: ReturnType<typeof fakePosta>; collectionAccess?: any; user?: any; matches?: boolean }) {
  const { posta, collectionAccess, user, matches, ...pluginOpts } = opts
  const config = postaPlugin({ mapOrder, config: posta.cfg, ...pluginOpts })(baseConfig(undefined, collectionAccess)) as any
  const orders = config.collections[0]
  const db = new Map<number, any>([[7, { id: 7, name: 'Janez Novak', email: 'janez@example.com', cod: true }]])
  const updates: any[] = []
  const sent: any[] = []
  const payload = {
    sendEmail: async (m: any) => {
      sent.push(m)
    },
    collections: { orders: { config: orders } },
    findByID: async ({ id }: any) => {
      const doc = db.get(Number(id))
      if (!doc) throw new Error('not found')
      return structuredClone(doc)
    },
    update: async ({ id, data, context }: any) => {
      updates.push({ data, context })
      const next = { ...db.get(Number(id)), ...data }
      db.set(Number(id), next)
      return structuredClone(next)
    },
    find: async ({ where }: any) => ({ docs: where?.and?.[0]?.id ? (matches ? [db.get(7)] : []) : [...db.values()].filter((d) => d.posta?.guid) }),
  }
  const call = async (method: string, path: string, body?: unknown, query = '') => {
    const ep = orders.endpoints.find((e: any) => e.method === method && e.path === path)
    if (!ep) throw new Error(`no endpoint ${method} ${path}`)
    const res: Response = await ep.handler({
      user: user === undefined ? { id: 1 } : user,
      payload,
      routeParams: path.startsWith('/:id') ? { id: '7' } : {},
      url: `http://localhost/api/orders/x${query}`,
      i18n: { language: 'sl' },
      json: async () => body ?? {},
    })
    const type = res.headers.get('Content-Type') ?? ''
    const out: any = type === 'application/pdf' ? Buffer.from(await res.arrayBuffer()) : type.startsWith('text/html') ? await res.text() : await res.json()
    return { status: res.status, body: out, res }
  }
  return { config, orders, db, updates, sent, call }
}

describe('postaPlugin config', () => {
  it('adds the panel, the missing fields and the endpoints to the orders collection only', () => {
    const out = postaPlugin({ mapOrder })(baseConfig()) as any
    const [orders, pages] = out.collections
    expect(orders.fields.map((f: any) => f.name)).toEqual(['postaPanel', 'name', 'trackingNumber', 'trackingUrl', 'posta'])
    expect(orders.fields[0].admin.components.Field).toBe(PANEL_COMPONENT)
    expect(orders.endpoints.map((e: any) => `${e.method} ${e.path}`)).toEqual([
      'get /:id/posta', 'post /:id/posta', 'post /:id/posta/refresh', 'get /:id/posta/label', 'post /:id/posta/cancel', 'get /posta/popis',
    ])
    expect(pages.endpoints).toBeUndefined()
  })

  it('keeps fields that already exist (also inside tabs and rows) and existing endpoints', () => {
    const fields = [
      { type: 'tabs', tabs: [{ label: 'Pošiljka', fields: [{ type: 'row', fields: [{ name: 'trackingNumber', type: 'text' }] }, ...postaFields().slice(1)] }] },
    ]
    const cfg = baseConfig(fields)
    cfg.collections[0].endpoints = [{ path: '/mine', method: 'get', handler: () => new Response('') }]
    const orders = (postaPlugin({ mapOrder, sendTracking: async () => {} })(cfg) as any).collections[0]
    expect(orders.fields.map((f: any) => f.name ?? f.type)).toEqual(['postaPanel', 'tabs', 'trackingEmailSentAt'])
    expect(orders.endpoints).toHaveLength(8)
    expect(orders.endpoints[0].path).toBe('/mine')
  })

  it('respects addFields/panel/disabled, custom names, and fails loudly on a wrong slug', () => {
    const bare = (postaPlugin({ mapOrder, addFields: false, panel: false })(baseConfig()) as any).collections[0]
    expect(bare.fields).toHaveLength(1)
    const renamed = (postaPlugin({ mapOrder, fields: { group: 'shipping', trackingNumber: 'tn' } })(baseConfig()) as any).collections[0]
    expect(renamed.fields.map((f: any) => f.name)).toEqual(['postaPanel', 'name', 'tn', 'trackingUrl', 'shipping'])
    const cfg = baseConfig()
    expect(postaPlugin({ mapOrder, disabled: true })(cfg)).toBe(cfg)
    expect(() => postaPlugin({ mapOrder, collection: 'narocila' })(baseConfig())).toThrow(/narocila/)
    expect(() => postaPlugin({} as any)(baseConfig())).toThrow(/mapOrder/)
  })

  it('hasField does not look inside named groups or named tabs', () => {
    expect(hasField([{ name: 'g', type: 'group', fields: [{ name: 'x', type: 'text' }] }] as any, 'x')).toBe(false)
    expect(hasField([{ type: 'tabs', tabs: [{ name: 't', fields: [{ name: 'x', type: 'text' }] }] }] as any, 'x')).toBe(false)
    expect(hasField([{ type: 'collapsible', label: 'c', fields: [{ name: 'x', type: 'text' }] }] as any, 'x')).toBe(true)
  })
})

describe('endpoints', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const service = (numbers = ['CE000000007SI']) =>
    fakePosta((route) => {
      if (route === 'eOddaja/R_GetGuid') return 'GUID-7'
      if (route === 'eOddaja/R_GetStatus') return okStatus(numbers)
      return true
    })

  const formBody = {
    parcelType: 133, weightGrams: 2400, codAmount: 59.9, declaredValue: 0, services: ['D+1', 'NOPE'], notifyEmail: true,
    addressee: { name: 'Janez Novak', name2: '', street: 'Prešernova ulica 12', postalCode: '4000', post: 'Kranj', country: 'si', phone: '041111222', email: 'janez@example.com' },
  }

  it('GET /:id/posta returns state and form defaults from mapOrder', async () => {
    const h = harness({ posta: service() })
    const r = await h.call('get', '/:id/posta')
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ configured: true, test: true, canSendTracking: false, payOnDelivery: true, labelFormat: 'a5' })
    expect(r.body.defaults).toMatchObject({ parcelType: 133, weightGrams: 2400, codAmount: 59.9, notifyEmail: true })
    expect(r.body.defaults.addressee).toMatchObject({ name: 'Janez Novak', country: 'SI', name2: '' })
    expect(r.body.types.map((t: any) => t.id)).toEqual([133, 135, 138, 107])
    expect(r.body.services[0]).toEqual({ code: 'D+1', label: 'Garancija dostave naslednji dan', types: [138, 133] })
  })

  it('reports "not configured" without calling mapOrder', async () => {
    const spy = vi.fn(mapOrder)
    const h = harness({ posta: service(), config: null, mapOrder: spy })
    expect((await h.call('get', '/:id/posta')).body).toMatchObject({ configured: false })
    expect(spy).not.toHaveBeenCalled()
    expect((await h.call('post', '/:id/posta', formBody)).status).toBe(500)
  })

  it('POST /:id/posta creates the shipment and stores guid, tracking number and link', async () => {
    const posta = service()
    const afterCreate = vi.fn(() => ({ shippedBy: 'posta' }))
    const h = harness({ posta, hooks: { afterCreate } })
    const pending = h.call('post', '/:id/posta', formBody)
    await vi.advanceTimersByTimeAsync(3100)
    const r = await pending
    expect(r).toMatchObject({ status: 200, body: { ok: true, trackingNumber: 'CE000000007SI' } })

    const order = h.db.get(7)
    expect(order).toMatchObject({
      trackingNumber: 'CE000000007SI',
      trackingUrl: 'https://moja.posta.si/tracking?trackingNumber=CE000000007SI',
      shippedBy: 'posta',
    })
    expect(order.posta).toMatchObject({ guid: 'GUID-7', status: 'ok', parcelType: 133, weightGrams: 2400, codAmount: 59.9, services: 'D+1', test: true, processNumber: 9001 })
    expect(h.updates.every((u) => u.context.postaUpdate === true)).toBe(true)
    expect(afterCreate).toHaveBeenCalledOnce()

    const sent = JSON.parse(posta.calls[1].body.Data)[0]
    expect(sent.comment2).toBe('Narocilo 7')
    expect(sent.addressee.addresseeCountryId).toBe('705')
    expect(sent.parcels[0].additionalServices).toEqual([{ code: 'D+1', amount: 0 }, { code: 'ODKBN', amount: 59.9 }])
    expect(sent.upn.UPNiban).toBe('SI56000000000000000')

    // A second create is refused until the first is cancelled.
    expect((await h.call('post', '/:id/posta', formBody)).status).toBe(409)
  })

  it('refuses invalid data before calling Pošta, and lets beforeCreate stop the submission', async () => {
    const posta = service()
    const h = harness({ posta, hooks: { beforeCreate: () => { throw new Error('Naročilo ni plačano.') } } })
    const bad = await h.call('post', '/:id/posta', { ...formBody, weightGrams: 0 })
    expect(bad.status).toBe(400)
    expect(bad.body.problems).toEqual(['Vpišite maso paketa (v gramih).'])
    const stopped = await h.call('post', '/:id/posta', formBody)
    expect(stopped).toMatchObject({ status: 400, body: { error: 'Naročilo ni plačano.' } })
    expect(posta.calls).toHaveLength(0)
  })

  it('answers 202 while Pošta is processing, and /refresh completes it later', async () => {
    let done = false
    const posta = fakePosta((route) => {
      if (route === 'eOddaja/R_GetGuid') return 'GUID-7'
      if (route === 'eOddaja/R_GetStatus') return done ? okStatus(['CE000000008SI']) : { ResultCode: 2, Errors: [], ParcelsNumbers: [] }
      return true
    })
    const h = harness({ posta })
    const pending = h.call('post', '/:id/posta', formBody)
    await vi.advanceTimersByTimeAsync(40_000)
    expect((await pending).status).toBe(202)
    expect(h.db.get(7).posta).toMatchObject({ guid: 'GUID-7', status: 'processing' })
    expect((await h.call('post', '/:id/posta', formBody)).status).toBe(409)

    done = true
    const refresh = h.call('post', '/:id/posta/refresh')
    await vi.advanceTimersByTimeAsync(3100)
    expect((await refresh).body).toEqual({ ok: true, trackingNumber: 'CE000000008SI' })
  })

  it('stores Pošta\'s refusal on the order and answers 422', async () => {
    const posta = fakePosta((route) =>
      route === 'eOddaja/R_GetGuid' ? 'G' : route === 'eOddaja/R_GetStatus' ? { ResultCode: 4, Errors: [{ Description: 'Napačna pošta naslovnika' }], ParcelsNumbers: [] } : true,
    )
    const h = harness({ posta })
    const pending = h.call('post', '/:id/posta', formBody)
    await vi.advanceTimersByTimeAsync(3100)
    expect(await pending).toMatchObject({ status: 422, body: { error: 'Napačna pošta naslovnika' } })
    expect(h.db.get(7).posta.status).toBe('error')
    expect(h.db.get(7).trackingNumber).toBeUndefined()
  })

  it('stores a connection failure and answers 502', async () => {
    const posta = fakePosta(() => { throw { code: 401 } })
    const h = harness({ posta })
    const r = await h.call('post', '/:id/posta', formBody)
    expect(r.status).toBe(502)
    expect(h.db.get(7).posta).toMatchObject({ status: 'error' })
    expect(h.db.get(7).posta.error).toContain('401 Unauthorized')
  })

  it('label, cancel, send-tracking and popis work on a created shipment', async () => {
    vi.useRealTimers()
    const doc = await PDFDocument.create()
    doc.addPage([292, 413])
    const a6 = Buffer.from(await doc.save()).toString('base64')
    const posta = fakePosta((route) => (route === 'eOddaja/R_GetDocument' ? a6 : true))
    const sendTracking = vi.fn(async () => ({ status: 'shipped' }))
    const afterCancel = vi.fn()
    const h = harness({ posta, sendTracking, hooks: { afterCancel } })
    h.db.set(7, {
      ...h.db.get(7), trackingNumber: 'CE9SI', trackingUrl: 'https://t/CE9SI',
      posta: { guid: 'GUID-9', status: 'ok', submittedAt: new Date().toISOString() },
    })

    const label = await h.call('get', '/:id/posta/label', undefined, '?format=a6')
    expect(label.res.headers.get('Content-Disposition')).toContain('spremnica-CE9SI-a6.pdf')
    expect(label.body.subarray(0, 4).toString()).toBe('%PDF')
    expect(h.db.get(7).posta.labelPrintedAt).toBeTruthy()
    expect(posta.calls[0].body).toMatchObject({ Guid: 'GUID-9', Data: 'CE9SI', PaperSize: null })

    expect((await h.call('post', '/:id/posta/send-tracking')).body).toEqual({ ok: true })
    expect(sendTracking).toHaveBeenCalledWith(expect.objectContaining({ trackingNumber: 'CE9SI', trackingUrl: 'https://t/CE9SI' }))
    expect(h.db.get(7)).toMatchObject({ status: 'shipped' })
    expect(h.db.get(7).trackingEmailSentAt).toBeTruthy()

    const popis = await h.call('get', '/posta/popis', undefined, '?date=2026-11-10')
    expect(popis.res.headers.get('Content-Disposition')).toContain('popis-oddanih-posiljk-2026-11-10.pdf')
    expect((await h.call('get', '/posta/popis', undefined, '?date=10.11.2026')).status).toBe(400)

    expect((await h.call('post', '/:id/posta/cancel')).body).toEqual({ ok: true })
    expect(posta.calls.at(-1)).toMatchObject({ route: 'eOddaja/D_PostDeleteParcel', body: { Guid: 'GUID-9', Data: 'CE9SI' } })
    expect(h.db.get(7)).toMatchObject({ trackingNumber: '', trackingUrl: '' })
    expect(h.db.get(7).posta).toMatchObject({ status: 'cancelled', cancelledNumber: 'CE9SI' })
    expect(afterCancel).toHaveBeenCalledOnce()
    expect((await h.call('get', '/:id/posta/label')).status).toBe(404)
  })

  it('access: anonymous is refused; the default follows the collection\'s update access; `access` overrides it', async () => {
    vi.useRealTimers()
    const posta = service()
    expect((await harness({ posta, user: null }).call('get', '/:id/posta')).status).toBe(403)

    const staffOnly = { update: ({ req }: any) => req.user?.role === 'staff' }
    expect((await harness({ posta, collectionAccess: staffOnly, user: { id: 2, role: 'customer' } }).call('get', '/:id/posta')).status).toBe(403)
    expect((await harness({ posta, collectionAccess: staffOnly, user: { id: 2, role: 'customer' } }).call('get', '/posta/popis')).status).toBe(403)
    expect((await harness({ posta, collectionAccess: staffOnly, user: { id: 3, role: 'staff' } }).call('get', '/:id/posta')).status).toBe(200)

    // A query constraint is checked against the order; without an id (popis) it is refused.
    const own = { update: () => ({ customer: { equals: 1 } }) }
    expect((await harness({ posta, collectionAccess: own, matches: true }).call('get', '/:id/posta')).status).toBe(200)
    expect((await harness({ posta, collectionAccess: own, matches: false }).call('get', '/:id/posta')).status).toBe(403)
    expect((await harness({ posta, collectionAccess: own, matches: true }).call('get', '/posta/popis')).status).toBe(403)

    // An explicit `access` replaces all of that.
    const custom = harness({ posta, collectionAccess: staffOnly, user: { id: 2, role: 'customer' }, access: ({ req }) => (req.user as any)?.id === 2 })
    expect((await custom.call('get', '/:id/posta')).status).toBe(200)
  })

  it('answers in English when the admin is not Slovenian', async () => {
    vi.useRealTimers()
    const open = postaPlugin({ mapOrder, config: service().cfg, access: () => true })(baseConfig()) as any
    const req = { user: null, payload: { findByID: async () => ({ id: 7, name: 'A' }) }, routeParams: { id: '7' }, i18n: { language: 'en' } }
    const res = await open.collections[0].endpoints[0].handler(req)
    const body = await res.json()
    expect(body.types[3].label).toBe('Parcel – international')
    expect(body.services[0].label).toBe('Guaranteed next-day delivery')
  })

  describe('tracking e-mail', () => {
    const brand = { name: 'Trgovina Test', logoUrl: 'https://shop.example/logo.png', supportEmail: 'info@shop.example', colors: { primary: '#e30613' } }
    const shipped = (h: ReturnType<typeof harness>, over: any = {}) =>
      h.db.set(7, { ...h.db.get(7), trackingNumber: 'CE9SI', trackingUrl: 'https://t/CE9SI', posta: { guid: 'G', status: 'ok', codAmount: 59.9 }, ...over })

    it('sends the built-in template through Payload, in the order\'s language, and stores the time', async () => {
      vi.useRealTimers()
      const afterSend = vi.fn(() => ({ status: 'shipped' }))
      const h = harness({ posta: service(), email: { brand, from: 'Trgovina <info@shop.example>', replyTo: 'info@shop.example', afterSend } })
      expect(h.orders.fields.map((f: any) => f.name)).toContain('trackingEmailSentAt')
      expect(h.orders.endpoints.map((e: any) => e.path)).toEqual(expect.arrayContaining(['/:id/posta/send-tracking', '/:id/posta/email-preview']))
      shipped(h, { locale: 'de' })

      const state = await h.call('get', '/:id/posta')
      expect(state.body).toMatchObject({ canSendTracking: true, canPreviewEmail: true })

      const r = await h.call('post', '/:id/posta/send-tracking')
      expect(r.body).toEqual({ ok: true, sentTo: 'janez@example.com' })
      expect(h.sent).toHaveLength(1)
      expect(h.sent[0]).toMatchObject({ to: 'janez@example.com', from: 'Trgovina <info@shop.example>', replyTo: 'info@shop.example', subject: 'Bestellung #7 wurde versandt — Sendungsnummer' })
      expect(h.sent[0].html).toContain('background:#e30613')
      expect(h.sent[0].html).toContain('href="https://t/CE9SI"')
      expect(h.sent[0].html).toContain('Bei Zustellung zahlen Sie 59,90')
      expect(h.sent[0].text).toContain('Sendungsnummer: CE9SI')
      expect(h.db.get(7)).toMatchObject({ status: 'shipped' })
      expect(h.db.get(7).trackingEmailSentAt).toBeTruthy()
      expect(afterSend).toHaveBeenCalledWith(expect.objectContaining({ locale: 'de', codAmount: 59.9, preview: false, trackingNumber: 'CE9SI' }))
    })

    it('uses a custom template, recipient, language, order number and texts when given', async () => {
      vi.useRealTimers()
      const render = vi.fn((c: any) => ({ subject: `Paket ${c.orderNumber}`, html: `<p>${c.brand.name} ${c.trackingNumber} ${c.locale}</p>` }))
      const h = harness({
        posta: service(),
        email: { brand: async ({ locale }) => ({ name: `Shop ${locale}` }), to: () => 'drugi@example.com', locale: () => 'hr', orderNumber: ({ order }) => `AV-${order.id}`, render },
      })
      shipped(h)
      await h.call('post', '/:id/posta/send-tracking')
      expect(h.sent[0]).toEqual({ to: 'drugi@example.com', subject: 'Paket AV-7', html: '<p>Shop hr CE9SI hr</p>' })

      const h2 = harness({ posta: service(), email: { brand, texts: { sl: { heading: 'Na poti!' } } } })
      shipped(h2)
      await h2.call('post', '/:id/posta/send-tracking')
      expect(h2.sent[0].html).toContain('Na poti!')
    })

    it('previews the e-mail as HTML, also before a shipment exists and in another language', async () => {
      vi.useRealTimers()
      const h = harness({ posta: service(), email: { brand } })
      const before = await h.call('get', '/:id/posta/email-preview')
      expect(before.res.headers.get('Content-Type')).toContain('text/html')
      expect(before.body).toContain('CE123456789SI')
      expect(before.body).toContain('Vaš paket je na poti')
      const mk = await h.call('get', '/:id/posta/email-preview', undefined, '?locale=mk')
      expect(mk.body).toContain('Вашата пратка е на пат')
      expect(h.sent).toHaveLength(0)
      expect(h.updates).toHaveLength(0)
    })

    it('refuses without a tracking number or a recipient, and reports a mailer failure', async () => {
      vi.useRealTimers()
      const h = harness({ posta: service(), email: { brand } })
      expect((await h.call('post', '/:id/posta/send-tracking')).status).toBe(400)
      shipped(h, { email: '' })
      expect((await h.call('post', '/:id/posta/send-tracking')).body.error).toBe('Naročilo nima e-pošte kupca.')

      const failing = harness({ posta: service(), email: { brand, render: () => { throw new Error('SMTP down') } } })
      shipped(failing)
      const r = await failing.call('post', '/:id/posta/send-tracking')
      expect(r).toMatchObject({ status: 502, body: { error: 'E-pošte ni bilo mogoče poslati: SMTP down' } })
      expect(failing.db.get(7).trackingEmailSentAt).toBeUndefined()
    })

    it('a custom sendTracking function takes over completely', async () => {
      vi.useRealTimers()
      const sendTracking = vi.fn(async () => {})
      const h = harness({ posta: service(), email: { brand }, sendTracking })
      shipped(h)
      expect(h.orders.endpoints.filter((e: any) => e.path === '/:id/posta/send-tracking')).toHaveLength(1)
      expect(h.orders.endpoints.some((e: any) => e.path === '/:id/posta/email-preview')).toBe(false)
      await h.call('post', '/:id/posta/send-tracking')
      expect(sendTracking).toHaveBeenCalledOnce()
      expect(h.sent).toHaveLength(0)
    })
  })

  it('passes panel theming options to the component and mapOrder notes to the panel', async () => {
    vi.useRealTimers()
    const themed = postaPlugin({ mapOrder, panel: { className: 'my-posta', styles: false } })(baseConfig()) as any
    expect(themed.collections[0].fields[0].admin.components.Field).toEqual({ path: PANEL_COMPONENT, clientProps: { className: 'my-posta', styles: false } })
    const h = harness({ posta: service(), mapOrder: (a) => ({ ...(mapOrder(a) as any), trackingNote: 'Opomba', trackingSentMessage: 'Poslano in odposlano.' }) })
    expect((await h.call('get', '/:id/posta')).body).toMatchObject({ trackingNote: 'Opomba', trackingSentMessage: 'Poslano in odposlano.' })
  })
})
