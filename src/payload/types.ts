import type { PayloadRequest } from 'payload'
import type { Addressee, EmailBrand, PostaConfig, ShipmentInput, ShipmentResult, TrackingEmailTextOverrides } from '../index'

/* eslint-disable @typescript-eslint/no-explicit-any */

export type Doc = Record<string, any>

/** What `mapOrder` tells the plugin about an order. Everything is a default the staff can still change in the form. */
export type OrderShipment = {
  /** Who the parcel goes to. `country` is ISO alpha-2 (default SI). */
  addressee: Partial<Addressee>
  /** Suggested parcel weight in grams, packaging included. */
  weightGrams?: number
  /** Cash on delivery to collect (0 / undefined = none). */
  codAmount?: number
  /** Suggested declared value (V). The box starts unticked; this is the amount offered when it is ticked. */
  declaredValue?: number
  /** Parcel type id — default: the smallest MojPaket for the weight (or the international type). */
  parcelType?: number
  /** Optional services ticked by default (codes from OPTIONAL_SERVICES). */
  services?: string[]
  /** Shown on Pošta tracking and on the COD payment. Default `Narocilo <id>`. */
  reference?: string
  /** Invoice number for parcels abroad. Default: the order id. */
  invoice?: string
  /** Let Pošta notify the customer by e-mail too. Default true. */
  notifyEmail?: boolean
  /** A short note under the weight field, e.g. "some items have no weight — weigh the parcel". */
  weightNote?: string
  /** True when the customer chose to pay on delivery — the form then reminds staff if COD is unticked. */
  payOnDelivery?: boolean
  /** A note under the "send tracking number" button, e.g. what happens to the order status. */
  trackingNote?: string
  /** Shown after the tracking e-mail was sent, instead of the plain "E-mail sent." */
  trackingSentMessage?: string
}

/** What a custom e-mail template receives. */
export type TrackingEmailContext = HookArgs & {
  trackingNumber: string
  trackingUrl: string
  /** Language the e-mail should be in (from `email.locale`, else the order's `locale` field, else 'sl'). */
  locale: string
  brand: EmailBrand
  /** Cash on delivery stored with the shipment (0 when none). */
  codAmount: number
  orderNumber: string | number
  /** True when rendering the preview, not sending. */
  preview: boolean
}

export type PostaEmailOptions = {
  /**
   * Look of the built-in template: logo, colours, font, footer. May depend on
   * the order (one brand per language / domain). Required unless you `render`
   * the e-mail yourself.
   */
  brand?: EmailBrand | ((args: { order: Doc; req: PayloadRequest; locale: string }) => EmailBrand | Promise<EmailBrand>)
  /** Recipient. Default: the order's `email` field. */
  to?: (args: { order: Doc; req: PayloadRequest }) => string | undefined | null
  /** Language of the e-mail. Default: the order's `locale` field, else 'sl'. */
  locale?: (args: { order: Doc; req: PayloadRequest }) => string | undefined | null
  /** Number shown as "Order #…". Default: the order id. */
  orderNumber?: (args: { order: Doc }) => string | number
  /** Change or add texts per language: `{ sl: { heading: '…' } }`. */
  texts?: TrackingEmailTextOverrides
  from?: string
  replyTo?: string
  bcc?: string | string[]
  /**
   * Replace the built-in template with your own HTML. Everything else (recipient,
   * sending, preview, `trackingEmailSentAt`) stays with the plugin.
   */
  render?: (ctx: TrackingEmailContext) => { subject: string; html: string; text?: string } | Promise<{ subject: string; html: string; text?: string }>
  /** After the e-mail went out. Return extra order fields (e.g. `{ status: 'shipped' }`) to save them. */
  afterSend?: (ctx: TrackingEmailContext) => HookResult
}

export type PostaPanelOptions = {
  /** Extra class on the panel's root element, for your admin CSS. */
  className?: string
  /** Set false to drop the built-in stylesheet entirely and style the `wps-*` classes yourself. Default true. */
  styles?: boolean
}

export type HookArgs = { order: Doc; req: PayloadRequest; config: PostaConfig }
/** A hook may return extra order fields; they are saved in the same update. */
export type HookResult = void | Doc | Promise<void | Doc>

export type PostaFieldNames = {
  /** Group field that stores the submission (guid, status, …). Default `posta`. */
  group: string
  /** Default `trackingNumber`. */
  trackingNumber: string
  /** Default `trackingUrl`. */
  trackingUrl: string
  /** Only used with `sendTracking`. Default `trackingEmailSentAt`. */
  trackingEmailSentAt: string
}

export type PostaPluginOptions = {
  /** Slug of the collection that holds orders. Default `orders`. */
  collection?: string
  /** Turns one of your orders into shipment defaults. The only required option. */
  mapOrder: (args: { order: Doc; req: PayloadRequest }) => OrderShipment | Promise<OrderShipment>
  /**
   * Pošta credentials: a config, or a function returning one (or null when not
   * set up). Default: `configFromEnv()` — the POSTA_* variables.
   */
  config?: PostaConfig | null | (() => PostaConfig | null | Promise<PostaConfig | null>)
  /**
   * Who may use the endpoints. Default: whoever passes the collection's own
   * `update` access for that order.
   */
  access?: (args: { req: PayloadRequest; id?: string | number }) => boolean | Promise<boolean>
  /** Rename the fields the plugin reads and writes. They must be top-level (tabs, rows and collapsibles are fine). */
  fields?: Partial<PostaFieldNames>
  /** Add the fields that are missing from the collection. Default true. */
  addFields?: boolean
  /** Add the admin panel above the order's fields. Default true; set false and place `postaPanelField()` yourself. An object themes it. */
  panel?: boolean | PostaPanelOptions
  /**
   * Let the plugin send the tracking e-mail: a built-in, brandable template in
   * sl / en / de / hr / sr / mk, or your own HTML through `render`. Sent with
   * Payload's e-mail adapter. Adds the "send tracking number" button and an
   * e-mail preview to the panel.
   */
  email?: PostaEmailOptions
  /**
   * Send the tracking number yourself, bypassing `email` altogether (another
   * mailer, SMS, …). When given, the panel shows the "send tracking number"
   * button; the time is stored in `trackingEmailSentAt`. Return extra order
   * fields (e.g. `{ status: 'shipped' }`) to save them too.
   */
  sendTracking?: (args: HookArgs & { trackingNumber: string; trackingUrl: string }) => HookResult
  hooks?: {
    /** Before anything is sent — throw to stop, with a message for the staff. */
    beforeCreate?: (args: HookArgs & { input: ShipmentInput }) => void | Promise<void>
    /** Pošta returned the tracking number. */
    afterCreate?: (args: HookArgs & { input?: ShipmentInput; result: ShipmentResult }) => HookResult
    /** The parcel was storno-ed. */
    afterCancel?: (args: HookArgs & { trackingNumber: string }) => HookResult
  }
  /** Passed as `context` on every order update the plugin makes, so your hooks can tell them apart. Default `{ postaUpdate: true }`. */
  updateContext?: Record<string, unknown>
  /** Language of messages: follow the admin language (default), or force one. */
  locale?: 'auto' | 'sl' | 'en'
  /** Leave the collection untouched (e.g. in an environment without Pošta). */
  disabled?: boolean
}

export type ResolvedOptions = Required<Pick<PostaPluginOptions, 'collection' | 'mapOrder' | 'addFields' | 'updateContext' | 'locale'>> &
  Pick<PostaPluginOptions, 'config' | 'access' | 'sendTracking' | 'hooks' | 'email'> & {
    fields: PostaFieldNames
    panel: boolean
    panelOptions: PostaPanelOptions
  }

export const resolveOptions = (o: PostaPluginOptions): ResolvedOptions => ({
  collection: o.collection || 'orders',
  mapOrder: o.mapOrder,
  config: o.config,
  access: o.access,
  sendTracking: o.sendTracking,
  email: o.email,
  hooks: o.hooks,
  addFields: o.addFields !== false,
  panel: o.panel !== false,
  panelOptions: typeof o.panel === 'object' && o.panel ? o.panel : {},
  updateContext: o.updateContext ?? { postaUpdate: true },
  locale: o.locale ?? 'auto',
  fields: {
    group: o.fields?.group || 'posta',
    trackingNumber: o.fields?.trackingNumber || 'trackingNumber',
    trackingUrl: o.fields?.trackingUrl || 'trackingUrl',
    trackingEmailSentAt: o.fields?.trackingEmailSentAt || 'trackingEmailSentAt',
  },
})
