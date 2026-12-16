import type { Endpoint, PayloadRequest } from 'payload'
import {
  buildRecord,
  buildTrackingEmail,
  configFromEnv,
  deleteParcel,
  getGuid,
  getPopis,
  interpretStatus,
  labelFormat,
  labelPdf,
  OPTIONAL_SERVICES,
  PARCEL_TYPES,
  postData,
  PostaError,
  suggestParcelType,
  trackingUrl,
  validateShipment,
  waitForStatus,
  type MessageLocale,
  type PostaConfig,
  type ShipmentInput,
  type ShipmentResult,
} from '../index'
import { localeOf, msg } from './messages'
import type { Doc, ResolvedOptions, TrackingEmailContext } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Endpoints the plugin adds to the orders collection (under /api/<collection>):
 *
 *   GET  /:id/posta                 state of the shipment + form defaults
 *   POST /:id/posta                 create the shipment (e-data → tracking number)
 *   POST /:id/posta/refresh         ask Pošta again when processing took longer than the wait
 *   GET  /:id/posta/label           the paketna spremnica PDF (?format=a5 | a6 | a4)
 *   POST /:id/posta/cancel          storno of the parcel's e-data
 *   POST /:id/posta/send-tracking   e-mail the tracking number (only with `email` or `sendTracking`)
 *   GET  /:id/posta/email-preview   the tracking e-mail as an HTML page (only with `email`; ?locale=xx)
 *   GET  /posta/popis               popis oddanih pošiljk for a day (?date=YYYY-MM-DD)
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const fail = (message: string, status = 400) => json({ error: message }, status)

const pdf = (buf: Buffer, name: string) =>
  new Response(new Uint8Array(buf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${name}"`, 'Cache-Control': 'no-store' },
  })

async function readBody(req: PayloadRequest): Promise<Doc> {
  try {
    return (await (req as any).json?.()) ?? {}
  } catch {
    return {}
  }
}

const idOf = (req: PayloadRequest) => (req.routeParams as any)?.id as string | number | undefined

export async function resolveConfig(o: Pick<ResolvedOptions, 'config'>): Promise<PostaConfig | null> {
  if (typeof o.config === 'function') return (await o.config()) ?? null
  if (o.config !== undefined) return o.config
  return configFromEnv()
}

/** Default access: the collection's own `update` access for this order (a logged-in user when it has none). */
async function allowed(o: ResolvedOptions, req: PayloadRequest, id?: string | number): Promise<boolean> {
  if (o.access) return Boolean(await o.access({ req, id }))
  if (!req.user) return false
  const update = (req.payload.collections as any)?.[o.collection]?.config?.access?.update
  if (typeof update !== 'function') return true
  const result = await update({ req, id })
  if (result === true) return true
  if (!result || typeof result !== 'object') return false
  // A query constraint: allowed only if this order matches it.
  if (id == null) return false
  const found = await req.payload.find({
    collection: o.collection as any,
    where: { and: [{ id: { equals: id } }, result] } as any,
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return found.docs.length > 0
}

export function createEndpoints(o: ResolvedOptions): Endpoint[] {
  const F = o.fields

  const loadOrder = async (req: PayloadRequest): Promise<Doc | null> => {
    const id = idOf(req)
    if (!id) return null
    try {
      return (await req.payload.findByID({ collection: o.collection as any, id, depth: 0, overrideAccess: true, req })) as Doc
    } catch {
      return null
    }
  }

  const save = async (req: PayloadRequest, id: number | string, data: Doc): Promise<Doc> =>
    (await req.payload.update({
      collection: o.collection as any,
      id,
      data: data as any,
      depth: 0,
      overrideAccess: true,
      context: o.updateContext,
      req,
    })) as Doc

  const postaMessage = (l: MessageLocale, err: unknown) =>
    err instanceof PostaError ? err.message : msg(l, 'connection', (err as Error)?.message ?? String(err))

  /** Guard + locale + config in one go. A Response means "answer with this". */
  const begin = async (req: PayloadRequest, needConfig = true) => {
    const l = localeOf(req, o.locale)
    if (!(await allowed(o, req, idOf(req)))) return { stop: fail(msg(l, 'forbidden'), 403) }
    const cfg = await resolveConfig(o)
    if (needConfig && !cfg) return { stop: fail(msg(l, 'notConfigured'), 500) }
    return { l, cfg: cfg as PostaConfig }
  }

  /** Order fields to save for a processed / pending / refused submission. */
  const patchFor = (order: Doc, r: ShipmentResult): Doc => {
    const posta = { ...(order[F.group] ?? {}), processNumber: r.processNumber ?? order[F.group]?.processNumber ?? null }
    if (r.state === 'ok') {
      return {
        [F.trackingNumber]: r.trackingNumber,
        [F.trackingUrl]: r.trackingUrl,
        [F.group]: { ...posta, status: 'ok', error: '' },
      }
    }
    if (r.state === 'processing') return { [F.group]: { ...posta, status: 'processing' } }
    return { [F.group]: { ...posta, status: 'error', error: r.error ?? '' } }
  }

  /** Save the outcome and turn it into the HTTP answer the panel expects. */
  const settle = async (req: PayloadRequest, l: MessageLocale, cfg: PostaConfig, order: Doc, r: ShipmentResult, input?: ShipmentInput) => {
    let data = patchFor(order, r)
    if (r.state === 'ok') {
      const extra = await o.hooks?.afterCreate?.({ order, req, config: cfg, input, result: r })
      if (extra && typeof extra === 'object') data = { ...data, ...extra }
    }
    const updated = await save(req, order.id, data)
    if (r.state === 'ok') return json({ ok: true, trackingNumber: updated[F.trackingNumber] })
    if (r.state === 'processing') return json({ pending: true }, 202)
    return fail(updated[F.group]?.error || msg(l, 'refused'), 422)
  }

  const endpoints: Endpoint[] = [
    {
      path: '/:id/posta',
      method: 'get',
      handler: async (req) => {
        const b = await begin(req, false)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)

        const state = {
          id: order.id,
          trackingNumber: order[F.trackingNumber] ?? '',
          trackingUrl: order[F.trackingUrl] ?? '',
          trackingEmailSentAt: order[F.trackingEmailSentAt] ?? null,
          posta: order[F.group] ?? null,
        }
        const canSendTracking = Boolean(o.sendTracking || o.email)
        const canPreviewEmail = Boolean(o.email && !o.sendTracking)
        if (!cfg) return json({ configured: false, test: true, state, canSendTracking, canPreviewEmail })

        const m = await o.mapOrder({ order, req })
        const a = m.addressee ?? {}
        const country = String(a.country || 'SI').toUpperCase()
        const weightGrams = Math.max(0, Math.round(Number(m.weightGrams) || 0))
        return json({
          configured: true,
          test: cfg.test,
          state,
          canSendTracking,
          canPreviewEmail,
          trackingNote: m.trackingNote ?? '',
          trackingSentMessage: m.trackingSentMessage ?? '',
          labelFormat: cfg.labelFormat,
          types: [
            ...Object.entries(PARCEL_TYPES).map(([id, t]) => ({ id: Number(id), label: t.label, maxGrams: t.maxGrams, domestic: true })),
            { id: cfg.intlParcelType, label: l === 'en' ? 'Parcel – international' : 'Paket – mednarodni', maxGrams: 30_000, domestic: false },
          ],
          services: OPTIONAL_SERVICES.map((s) => ({ code: s.code, label: s[l], types: s.types })),
          weightNote: m.weightNote ?? '',
          payOnDelivery: Boolean(m.payOnDelivery),
          defaults: {
            parcelType: m.parcelType ?? suggestParcelType(weightGrams, country, cfg.intlParcelType),
            weightGrams,
            codAmount: Number(m.codAmount) || 0,
            declaredValue: Number(m.declaredValue) || 0,
            services: m.services ?? [],
            notifyEmail: m.notifyEmail !== false,
            addressee: {
              name: a.name ?? '',
              name2: a.name2 ?? '',
              street: a.street ?? '',
              postalCode: a.postalCode ?? '',
              post: a.post ?? '',
              country,
              phone: a.phone ?? '',
              email: a.email ?? '',
            },
          },
        })
      },
    },

    {
      path: '/:id/posta',
      method: 'post',
      handler: async (req) => {
        const b = await begin(req)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)
        const current = order[F.group] ?? {}
        if (order[F.trackingNumber] && current.status === 'ok') return fail(msg(l, 'exists', order[F.trackingNumber]), 409)
        if (current.status === 'processing') return fail(msg(l, 'stillProcessing'), 409)

        const body = await readBody(req)
        const a = body.addressee ?? {}
        const m = await o.mapOrder({ order, req })
        const input: ShipmentInput = {
          parcelType: Number(body.parcelType),
          weightGrams: Number(body.weightGrams),
          codAmount: Number(body.codAmount) || 0,
          declaredValue: Number(body.declaredValue) || 0,
          services: (Array.isArray(body.services) ? body.services : [])
            .map(String)
            .filter((c: string) => OPTIONAL_SERVICES.some((s) => s.code === c)),
          addressee: {
            name: String(a.name ?? ''),
            name2: String(a.name2 ?? ''),
            street: String(a.street ?? ''),
            postalCode: String(a.postalCode ?? ''),
            post: String(a.post ?? ''),
            country: String(a.country ?? 'SI').toUpperCase(),
            phone: String(a.phone ?? ''),
            email: body.notifyEmail === false ? '' : String(a.email ?? ''),
          },
          reference: m.reference || `Narocilo ${order.id}`,
          invoice: m.invoice || String(order.id),
        }
        const problems = validateShipment(input, l)
        if (problems.length) return json({ error: problems.join(' '), problems }, 400)
        try {
          await o.hooks?.beforeCreate?.({ order, req, config: cfg, input })
        } catch (err) {
          return fail((err as Error)?.message ?? String(err), 400)
        }

        let guid: string
        try {
          guid = await getGuid(cfg)
          await postData(cfg, guid, [buildRecord(input, { codCode: cfg.codCode, codIban: cfg.codIban })])
        } catch (err) {
          await save(req, order.id, { [F.group]: { ...current, status: 'error', error: postaMessage(l, err) } })
          return fail(postaMessage(l, err), 502)
        }

        // Saved before polling: if the wait below is cut short, the guid is not lost.
        const submitted = await save(req, order.id, {
          [F.group]: {
            guid,
            parcelType: input.parcelType,
            weightGrams: input.weightGrams,
            codAmount: input.codAmount || 0,
            declaredValue: input.declaredValue || 0,
            services: input.services.join(','),
            submittedAt: new Date().toISOString(),
            test: cfg.test,
            status: 'processing',
            error: '',
            processNumber: null,
            labelPrintedAt: null,
            cancelledAt: null,
            cancelledNumber: '',
          },
        })

        try {
          const st = await waitForStatus(cfg, guid, 25_000)
          return await settle(req, l, cfg, submitted, interpretStatus(guid, st, l), input)
        } catch (err) {
          return json({ pending: true, warning: postaMessage(l, err) }, 202)
        }
      },
    },

    {
      path: '/:id/posta/refresh',
      method: 'post',
      handler: async (req) => {
        const b = await begin(req)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)
        const guid = order[F.group]?.guid
        if (!guid) return fail(msg(l, 'noSubmission'))
        try {
          const st = await waitForStatus(cfg, guid, 10_000)
          return await settle(req, l, cfg, order, interpretStatus(guid, st, l))
        } catch (err) {
          return fail(postaMessage(l, err), 502)
        }
      },
    },

    {
      path: '/:id/posta/label',
      method: 'get',
      handler: async (req) => {
        const b = await begin(req)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        const posta = order?.[F.group]
        const number = order?.[F.trackingNumber]
        if (!order || !number || !posta?.guid) return fail(msg(l, 'noParcel'), 404)
        const q = new URL(req.url || 'http://x').searchParams
        const format = labelFormat(q.get('format'), cfg.labelFormat)
        try {
          const file = await labelPdf(cfg, posta.guid, [number], format)
          if (!posta.labelPrintedAt) {
            await save(req, order.id, { [F.group]: { ...posta, labelPrintedAt: new Date().toISOString() } })
          }
          return pdf(file, `spremnica-${number}-${format}.pdf`)
        } catch (err) {
          return fail(postaMessage(l, err), 502)
        }
      },
    },

    {
      path: '/:id/posta/cancel',
      method: 'post',
      handler: async (req) => {
        const b = await begin(req)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)
        const posta = order[F.group] ?? {}
        const number = order[F.trackingNumber]
        if (posta.guid && number && posta.status === 'ok') {
          try {
            await deleteParcel(cfg, posta.guid, number)
          } catch (err) {
            return fail(postaMessage(l, err), 502)
          }
        }
        let data: Doc = {
          [F.trackingNumber]: '',
          [F.trackingUrl]: '',
          [F.group]: { ...posta, status: 'cancelled', error: '', cancelledAt: new Date().toISOString(), cancelledNumber: number || '' },
        }
        const extra = await o.hooks?.afterCancel?.({ order, req, config: cfg, trackingNumber: number || '' })
        if (extra && typeof extra === 'object') data = { ...data, ...extra }
        await save(req, order.id, data)
        return json({ ok: true })
      },
    },

    {
      path: '/posta/popis',
      method: 'get',
      handler: async (req) => {
        const b = await begin(req)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const date = new URL(req.url || 'http://x').searchParams.get('date') || new Date().toISOString().slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(msg(l, 'badDate'))
        /**
         * Pošta ties the popis to a submission: a fresh GUID gets 560 NoData. So
         * the GUID of that day's latest shipment is used; with a date, the popis
         * lists the whole day (verified on the test server, 2026-11-10).
         */
        const start = new Date(`${date}T00:00:00`)
        const end = new Date(start.getTime() + 86_400_000)
        const day = await req.payload.find({
          collection: o.collection as any,
          where: {
            and: [
              { [`${F.group}.submittedAt`]: { greater_than_equal: start.toISOString() } },
              { [`${F.group}.submittedAt`]: { less_than: end.toISOString() } },
              { [`${F.group}.guid`]: { exists: true } },
            ],
          } as any,
          sort: `-${F.group}.submittedAt`,
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })
        const guid = (day.docs[0] as any)?.[F.group]?.guid
        if (!guid) return fail(msg(l, 'noneThatDay', date), 404)
        try {
          return pdf(await getPopis(cfg, guid, date), `popis-oddanih-posiljk-${date}.pdf`)
        } catch (err) {
          return fail(postaMessage(l, err), 502)
        }
      },
    },
  ]

  /** Everything a template needs for this order. */
  const emailContext = async (req: PayloadRequest, order: Doc, cfg: PostaConfig, preview: boolean, localeOverride?: string | null): Promise<TrackingEmailContext> => {
    const e = o.email!
    const number = String(order[F.trackingNumber] || '') || (preview ? 'CE123456789SI' : '')
    const locale = String(localeOverride || e.locale?.({ order, req }) || order.locale || 'sl')
    return {
      order,
      req,
      config: cfg,
      trackingNumber: number,
      trackingUrl: String(order[F.trackingUrl] || '') || trackingUrl(number),
      locale,
      brand: (typeof e.brand === 'function' ? await e.brand({ order, req, locale }) : e.brand) ?? { name: '' },
      codAmount: Number(order[F.group]?.codAmount) || 0,
      orderNumber: e.orderNumber ? e.orderNumber({ order }) : order.id,
      preview,
    }
  }

  const renderEmail = async (ctx: TrackingEmailContext) =>
    o.email!.render
      ? await o.email!.render(ctx)
      : buildTrackingEmail({
          brand: ctx.brand,
          trackingNumber: ctx.trackingNumber,
          trackingUrl: ctx.trackingUrl,
          orderNumber: ctx.orderNumber,
          locale: ctx.locale,
          codAmount: ctx.codAmount,
          texts: o.email!.texts,
        })

  if (o.email && !o.sendTracking) {
    endpoints.push({
      path: '/:id/posta/send-tracking',
      method: 'post',
      handler: async (req) => {
        const b = await begin(req, false)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)
        if (!order[F.trackingNumber]) return fail(msg(l, 'noTracking'))
        const e = o.email!
        const to = String((e.to ? e.to({ order, req }) : order.email) || '').trim()
        if (!to) return fail(msg(l, 'noRecipient'))
        let ctx: TrackingEmailContext
        try {
          ctx = await emailContext(req, order, cfg, false)
          const mail = await renderEmail(ctx)
          await req.payload.sendEmail({
            to,
            subject: mail.subject,
            html: mail.html,
            ...(mail.text ? { text: mail.text } : {}),
            ...(e.from ? { from: e.from } : {}),
            ...(e.replyTo ? { replyTo: e.replyTo } : {}),
            ...(e.bcc ? { bcc: e.bcc } : {}),
          })
        } catch (err) {
          return fail(msg(l, 'mailFailed', (err as Error)?.message ?? String(err)), 502)
        }
        const extra = await e.afterSend?.(ctx)
        await save(req, order.id, { [F.trackingEmailSentAt]: new Date().toISOString(), ...(extra && typeof extra === 'object' ? extra : {}) })
        return json({ ok: true, sentTo: to })
      },
    })

    endpoints.push({
      path: '/:id/posta/email-preview',
      method: 'get',
      handler: async (req) => {
        const b = await begin(req, false)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)
        try {
          const locale = new URL(req.url || 'http://x').searchParams.get('locale')
          const mail = await renderEmail(await emailContext(req, order, cfg, true, locale))
          return new Response(mail.html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Email-Subject': encodeURIComponent(mail.subject) } })
        } catch (err) {
          return fail((err as Error)?.message ?? String(err), 500)
        }
      },
    })
  }

  if (o.sendTracking) {
    endpoints.push({
      path: '/:id/posta/send-tracking',
      method: 'post',
      handler: async (req) => {
        const b = await begin(req, false)
        if (b.stop) return b.stop
        const { l, cfg } = b
        const order = await loadOrder(req)
        if (!order) return fail(msg(l, 'noOrder'), 404)
        const number = order[F.trackingNumber]
        if (!number) return fail(msg(l, 'noTracking'))
        let extra: Doc | void
        try {
          extra = await o.sendTracking!({ order, req, config: cfg, trackingNumber: number, trackingUrl: order[F.trackingUrl] ?? '' })
        } catch (err) {
          return fail(msg(l, 'mailFailed', (err as Error)?.message ?? String(err)), 502)
        }
        await save(req, order.id, { [F.trackingEmailSentAt]: new Date().toISOString(), ...(extra && typeof extra === 'object' ? extra : {}) })
        return json({ ok: true })
      },
    })
  }

  return endpoints
}
