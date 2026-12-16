/**
 * "Your parcel is on its way" — the tracking e-mail, framework-free.
 *
 * `buildTrackingEmail()` returns subject + HTML + plain text. The look comes
 * from an `EmailBrand` (logo, colours, font, footer); the words come from
 * built-in texts in six languages, each of which can be overridden.
 * Send the result with whatever mailer the project uses.
 */

export type EmailBrand = {
  /** Shop name — shown when there is no logo, in the footer and as the logo's alt text. */
  name: string
  /** Absolute URL of the logo (PNG/JPG; many mail clients do not show SVG). */
  logoUrl?: string
  /** Logo width in px. Default 160. */
  logoWidth?: number
  /** Shop address the logo and the footer name link to. */
  url?: string
  /** Shown in "Questions? …". Without it that line is left out. */
  supportEmail?: string
  colors?: {
    /** Button, badge and tracking-number accent. Default #111827. */
    primary?: string
    /** Text on the button and badge. Default #ffffff. */
    onPrimary?: string
    /** Body text. Default #1f2937. */
    text?: string
    /** Labels and the footer. Default #6b7280. */
    muted?: string
    /** Page background. Default #f3f4f6. */
    background?: string
    /** The card. Default #ffffff. */
    card?: string
    /** Lines. Default #e5e7eb. */
    border?: string
    /** Background of the header strip that holds the logo. Default: same as the card. */
    header?: string
    /** Colour of the shop name in the header when there is no logo. Default: same as text. */
    onHeader?: string
  }
  /** CSS font stack. Default: system sans-serif. */
  fontFamily?: string
  /** Corner radius of the card and button in px. Default 8. */
  radius?: number
  /** Extra footer lines (company name, address, …). Plain text; one entry per line. */
  footer?: string | string[]
}

export const TRACKING_EMAIL_LOCALES = ['sl', 'en', 'de', 'hr', 'sr', 'mk'] as const
export type TrackingEmailLocale = (typeof TRACKING_EMAIL_LOCALES)[number]

/**
 * Every piece of text in the e-mail. Placeholders: {order} order number,
 * {tracking} tracking number, {amount} cash-on-delivery amount, {email} support
 * address, {brand} shop name.
 */
export type TrackingEmailTexts = {
  subject: string
  /** Inbox preview line. */
  preheader: string
  badge: string
  heading: string
  hello: string
  intro: string
  orderLabel: string
  trackingLabel: string
  carrierLabel: string
  carrier: string
  button: string
  /** Lead-in for the link in the plain-text version. */
  plainLink: string
  /** Shown only when there is a cash-on-delivery amount. */
  cod: string
  /** Shown only when the brand has a supportEmail. */
  questions: string
}

export const TRACKING_EMAIL_TEXTS: Record<TrackingEmailLocale, TrackingEmailTexts> = {
  sl: {
    subject: 'Naročilo #{order} je odposlano — številka za sledenje',
    preheader: 'Številka za sledenje: {tracking}',
    badge: 'Odposlano',
    heading: 'Vaš paket je na poti',
    hello: 'Pozdravljeni,',
    intro: 'Paket smo predali Pošti Slovenije. Pot pošiljke lahko spremljate s spodnjo številko za sledenje.',
    orderLabel: 'Naročilo',
    trackingLabel: 'Številka za sledenje',
    carrierLabel: 'Prevoznik',
    carrier: 'Pošta Slovenije',
    button: 'Sledi pošiljki',
    plainLink: 'Pošiljko spremljate tukaj',
    cod: 'Ob prevzemu poravnate {amount} (plačilo po povzetju).',
    questions: 'Vprašanja? Odgovorite na to sporočilo ali pišite na {email}.',
  },
  en: {
    subject: 'Order #{order} has shipped — tracking number',
    preheader: 'Tracking number: {tracking}',
    badge: 'Shipped',
    heading: 'Your parcel is on its way',
    hello: 'Hello,',
    intro: 'We have handed your parcel to Pošta Slovenije. You can follow it with the tracking number below.',
    orderLabel: 'Order',
    trackingLabel: 'Tracking number',
    carrierLabel: 'Carrier',
    carrier: 'Pošta Slovenije',
    button: 'Track parcel',
    plainLink: 'Track your parcel here',
    cod: 'Please pay {amount} on delivery (cash on delivery).',
    questions: 'Questions? Reply to this email or write to {email}.',
  },
  de: {
    subject: 'Bestellung #{order} wurde versandt — Sendungsnummer',
    preheader: 'Sendungsnummer: {tracking}',
    badge: 'Versandt',
    heading: 'Ihr Paket ist unterwegs',
    hello: 'Guten Tag,',
    intro: 'Wir haben Ihr Paket an Pošta Slovenije übergeben. Mit der Sendungsnummer unten können Sie es verfolgen.',
    orderLabel: 'Bestellung',
    trackingLabel: 'Sendungsnummer',
    carrierLabel: 'Versanddienst',
    carrier: 'Pošta Slovenije',
    button: 'Sendung verfolgen',
    plainLink: 'Sendung hier verfolgen',
    cod: 'Bei Zustellung zahlen Sie {amount} (Nachnahme).',
    questions: 'Fragen? Antworten Sie auf diese E-Mail oder schreiben Sie an {email}.',
  },
  hr: {
    subject: 'Narudžba #{order} je poslana — broj za praćenje',
    preheader: 'Broj za praćenje: {tracking}',
    badge: 'Poslano',
    heading: 'Vaš paket je na putu',
    hello: 'Poštovani,',
    intro: 'Paket smo predali Pošti Slovenije. Pošiljku možete pratiti pomoću broja za praćenje u nastavku.',
    orderLabel: 'Narudžba',
    trackingLabel: 'Broj za praćenje',
    carrierLabel: 'Prijevoznik',
    carrier: 'Pošta Slovenije',
    button: 'Prati pošiljku',
    plainLink: 'Pošiljku pratite ovdje',
    cod: 'Pri preuzimanju plaćate {amount} (plaćanje pouzećem).',
    questions: 'Pitanja? Odgovorite na ovu poruku ili pišite na {email}.',
  },
  sr: {
    subject: 'Porudžbina #{order} je poslata — broj za praćenje',
    preheader: 'Broj za praćenje: {tracking}',
    badge: 'Poslato',
    heading: 'Vaš paket je na putu',
    hello: 'Poštovani,',
    intro: 'Paket smo predali Pošti Slovenije. Pošiljku možete pratiti pomoću broja za praćenje u nastavku.',
    orderLabel: 'Porudžbina',
    trackingLabel: 'Broj za praćenje',
    carrierLabel: 'Prevoznik',
    carrier: 'Pošta Slovenije',
    button: 'Prati pošiljku',
    plainLink: 'Pošiljku pratite ovde',
    cod: 'Prilikom preuzimanja plaćate {amount} (plaćanje pouzećem).',
    questions: 'Pitanja? Odgovorite na ovu poruku ili pišite na {email}.',
  },
  mk: {
    subject: 'Нарачката #{order} е испратена — број за следење',
    preheader: 'Број за следење: {tracking}',
    badge: 'Испратено',
    heading: 'Вашата пратка е на пат',
    hello: 'Почитувани,',
    intro: 'Пакетот го предадовме на Pošta Slovenije. Пратката можете да ја следите со бројот за следење подолу.',
    orderLabel: 'Нарачка',
    trackingLabel: 'Број за следење',
    carrierLabel: 'Превозник',
    carrier: 'Pošta Slovenije',
    button: 'Следи пратка',
    plainLink: 'Следете ја пратката овде',
    cod: 'При преземање плаќате {amount} (плаќање при достава).',
    questions: 'Прашања? Одговорете на оваа порака или пишете на {email}.',
  },
}

/** Per-language overrides: `{ sl: { heading: '…' }, de: { … } }`. A new language key needs every text. */
export type TrackingEmailTextOverrides = { [locale: string]: Partial<TrackingEmailTexts> }

export type TrackingEmailInput = {
  brand: EmailBrand
  trackingNumber: string
  /** Default: the public Pošta tracking link for the number. */
  trackingUrl?: string
  /** Shown as "Order #…". Left out when not given. */
  orderNumber?: string | number
  /** Language code; anything unknown falls back to `fallbackLocale`. Default 'sl'. */
  locale?: string
  /** Default 'en'. */
  fallbackLocale?: TrackingEmailLocale
  /** Cash on delivery the customer still has to pay; adds one line. */
  codAmount?: number
  /** Default 'EUR'. */
  currency?: string
  texts?: TrackingEmailTextOverrides
}

export type TrackingEmail = { subject: string; html: string; text: string; locale: string }

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/** Only http(s) and mailto links make it into the HTML. */
const safeUrl = (v?: string) => (v && /^(https?:\/\/|mailto:)/i.test(v.trim()) ? v.trim() : '')
/** A CSS value from options: anything that could break out of a style attribute is dropped. */
const css = (v: string | undefined, fallback: string) => (v && !/[;{}<>"]/.test(v) ? v : fallback)

const INTL: Record<string, string> = { sl: 'sl-SI', en: 'en-GB', de: 'de-DE', hr: 'hr-HR', sr: 'sr-Latn-RS', mk: 'mk-MK' }

/** Which built-in (or overridden) language a locale string resolves to. */
export function trackingEmailLocale(locale: string | undefined, texts?: TrackingEmailTextOverrides, fallback: TrackingEmailLocale = 'en'): string {
  const want = String(locale || 'sl').toLowerCase()
  const short = want.split(/[-_]/)[0]
  const known = (l: string) => l in TRACKING_EMAIL_TEXTS || (texts ? l in texts : false)
  return known(want) ? want : known(short) ? short : fallback
}

export function buildTrackingEmail(input: TrackingEmailInput): TrackingEmail {
  const number = String(input.trackingNumber || '').trim()
  if (!number) throw new Error('buildTrackingEmail: trackingNumber is required.')
  const brand = input.brand
  if (!brand?.name) throw new Error('buildTrackingEmail: brand.name is required.')

  const fallback = input.fallbackLocale ?? 'en'
  const locale = trackingEmailLocale(input.locale, input.texts, fallback)
  const base = TRACKING_EMAIL_TEXTS[locale as TrackingEmailLocale] ?? TRACKING_EMAIL_TEXTS[fallback]
  const t: TrackingEmailTexts = { ...base, ...(input.texts?.[locale] ?? {}) }

  const link = safeUrl(input.trackingUrl) || `https://moja.posta.si/tracking?trackingNumber=${encodeURIComponent(number)}`
  const cod = Number(input.codAmount) > 0 ? Number(input.codAmount) : 0
  const amount = cod
    ? new Intl.NumberFormat(INTL[locale] ?? INTL[fallback], { style: 'currency', currency: input.currency || 'EUR' }).format(cod)
    : ''
  const order = input.orderNumber == null || input.orderNumber === '' ? '' : String(input.orderNumber)
  const vars: Record<string, string> = { order, tracking: number, amount, email: brand.supportEmail ?? '', brand: brand.name }
  const fill = (s: string) =>
    s
      .replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m))
      // Without an order number "Order # has shipped" would read oddly.
      .replace(/\s*#(?=\s)/g, order ? '$&' : '')
      .replace(/\s{2,}/g, ' ')
      .trim()

  const c = brand.colors ?? {}
  const primary = css(c.primary, '#111827')
  const onPrimary = css(c.onPrimary, '#ffffff')
  const text = css(c.text, '#1f2937')
  const muted = css(c.muted, '#6b7280')
  const bg = css(c.background, '#f3f4f6')
  const card = css(c.card, '#ffffff')
  const border = css(c.border, '#e5e7eb')
  const header = css(c.header, card)
  const onHeader = css(c.onHeader, text)
  const font = css(brand.fontFamily, "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif").replace(/"/g, "'")
  const radius = Number.isFinite(Number(brand.radius)) && brand.radius != null ? Math.max(0, Number(brand.radius)) : 8
  const logo = safeUrl(brand.logoUrl)
  const site = safeUrl(brand.url)
  const logoWidth = Math.min(480, Math.max(40, Number(brand.logoWidth) || 160))
  const footerLines = (Array.isArray(brand.footer) ? brand.footer : brand.footer ? String(brand.footer).split('\n') : []).filter(Boolean)

  const subject = fill(t.subject)
  const notes = [cod ? fill(t.cod) : '', brand.supportEmail ? fill(t.questions) : ''].filter(Boolean)
  const rows: [string, string, boolean][] = [
    ...(order ? ([[t.orderLabel, `#${order}`, false]] as [string, string, boolean][]) : []),
    [t.trackingLabel, number, true],
    [t.carrierLabel, t.carrier, false],
  ]

  const brandMark = logo
    ? `<img src="${esc(logo)}" width="${logoWidth}" alt="${esc(brand.name)}" style="display:block;border:0;outline:none;max-width:100%;height:auto;margin:0 auto">`
    : `<span style="font-size:20px;font-weight:700;color:${onHeader}">${esc(brand.name)}</span>`

  const html = `<!doctype html>
<html lang="${esc(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${bg};font-family:${font};color:${text};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(fill(t.preheader))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${card};border:1px solid ${border};border-radius:${radius}px;overflow:hidden">
<tr><td align="center" style="padding:24px 28px;background:${header};border-bottom:1px solid ${border}">${site ? `<a href="${esc(site)}" style="text-decoration:none">${brandMark}</a>` : brandMark}</td></tr>
<tr><td style="padding:28px 28px 8px;font-family:${font}">
<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${primary};color:${onPrimary};font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase">${esc(t.badge)}</span>
<h1 style="margin:16px 0 12px;font-size:24px;line-height:1.25;color:${text}">${esc(fill(t.heading))}</h1>
<p style="margin:0 0 8px;font-size:15px;line-height:1.6">${esc(fill(t.hello))}</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6">${esc(fill(t.intro))}</p>
</td></tr>
<tr><td style="padding:0 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${border};border-radius:${Math.min(radius, 8)}px">
${rows
  .map(
    ([label, value, strong], i) =>
      `<tr><td style="padding:12px 16px;font-size:13px;color:${muted};font-family:${font}${i ? `;border-top:1px solid ${border}` : ''}">${esc(label)}</td><td align="right" style="padding:12px 16px;font-family:${font};font-size:${strong ? 17 : 15}px;font-weight:${strong ? 700 : 600};color:${strong ? primary : text}${i ? `;border-top:1px solid ${border}` : ''}">${esc(value)}</td></tr>`,
  )
  .join('\n')}
</table>
</td></tr>
<tr><td align="center" style="padding:24px 28px 8px">
<a href="${esc(link)}" style="display:inline-block;padding:14px 28px;border-radius:${radius}px;background:${primary};color:${onPrimary};font-family:${font};font-size:16px;font-weight:700;text-decoration:none">${esc(t.button)}</a>
</td></tr>
<tr><td style="padding:12px 28px 28px;font-family:${font}">
${notes.map((n) => `<p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:${text}">${esc(n)}</p>`).join('\n')}
</td></tr>
<tr><td align="center" style="padding:18px 28px;border-top:1px solid ${border};font-family:${font};font-size:12px;line-height:1.6;color:${muted}">
${site ? `<a href="${esc(site)}" style="color:${muted};text-decoration:underline">${esc(brand.name)}</a>` : esc(brand.name)}${footerLines.map((l) => `<br>${esc(l)}`).join('')}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`

  const plain = [
    fill(t.hello),
    '',
    fill(t.intro),
    '',
    ...(order ? [`${t.orderLabel}: #${order}`] : []),
    `${t.trackingLabel}: ${number}`,
    `${t.plainLink}: ${link}`,
    ...(notes.length ? ['', ...notes] : []),
    '',
    brand.name,
    ...footerLines,
  ].join('\n')

  return { subject, html, text: plain, locale }
}
