import type { PostaConfig } from './config'

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * What a shipment looks like to Pošta (eOddajaData, "Navodila za pripravo
 * podatkovne strukture JSON", 12/2025) and the choices an admin form offers.
 *
 * Parcel types and services follow "Seznam pošiljk in storitev MINI-MIDI-MAXI"
 * from a MojPaket contract. International parcels are not on that list: the
 * type id comes from `config.intlParcelType` (default 107 Paket – mednarodni)
 * — confirm it with Pošta before the first parcel abroad.
 */

export const PARCEL_TYPES = {
  138: { label: 'MojPaket Mini', maxGrams: 500 },
  133: { label: 'MojPaket Midi', maxGrams: 31_500 },
  135: { label: 'MojPaket Maxi', maxGrams: 1_000_000 },
} as const

export const DEFAULT_INTL_PARCEL_TYPE = 107

export type ServiceDef = { code: string; sl: string; en: string; types: number[] }

/** Services a form can offer, with the parcel types they are allowed on. COD and value are handled apart. */
export const OPTIONAL_SERVICES: ServiceDef[] = [
  { code: 'D+1', sl: 'Garancija dostave naslednji dan', en: 'Guaranteed next-day delivery', types: [138, 133] },
  { code: 'DOB', sl: 'Dobavnica (vrne se potrjena)', en: 'Delivery note (returned signed)', types: [133, 135] },
  { code: 'DO10.URE', sl: 'Dostava do 10. ure (samo za pošte s seznama posta.si)', en: 'Delivery by 10:00 (only post offices on the posta.si list)', types: [133] },
  { code: 'PO16.URI', sl: 'Dostava po 16. uri', en: 'Delivery after 16:00', types: [133] },
  { code: 'D.18-20.U', sl: 'Dostava med 18. in 20. uro (Ljubljana)', en: 'Delivery 18:00–20:00 (Ljubljana)', types: [133] },
  { code: 'RMA', sl: 'Ročna manipulacija', en: 'Manual handling', types: [133] },
  { code: 'AR', sl: 'Povratnica', en: 'Advice of delivery', types: [133] },
]
/** Delivery-time services exclude each other (table 5, *). */
export const EXCLUSIVE_TIME = ['D+1', 'DO10.URE', 'PO16.URI', 'D.18-20.U', 'D+0']

/** ISO 3166 numeric ids as in Pošta's "Kode držav" (checked against the file). */
const COUNTRY_IDS: Record<string, string> = {
  SI: '705', AT: '040', BE: '056', BG: '100', CY: '196', CZ: '203', DK: '208', EE: '233', FI: '246',
  FR: '250', GR: '300', HR: '191', IE: '372', IT: '380', LT: '440', LU: '442', LV: '428', MT: '470',
  NL: '528', DE: '276', PL: '616', PT: '620', RO: '642', SE: '752', SK: '703', ES: '724', HU: '348',
}
export const countryId = (alpha2?: string | null) => COUNTRY_IDS[String(alpha2 || 'SI').toUpperCase()] ?? null
/** Countries (ISO alpha-2) the builder knows Pošta's id for. */
export const SUPPORTED_COUNTRIES = Object.keys(COUNTRY_IDS)

/** Smallest MojPaket that takes the weight; `intlType` for anything outside Slovenia. */
export function suggestParcelType(grams: number, country?: string | null, intlType: number = DEFAULT_INTL_PARCEL_TYPE): number {
  if (String(country || 'SI').toUpperCase() !== 'SI') return intlType || DEFAULT_INTL_PARCEL_TYPE
  if (grams <= 500) return 138
  if (grams <= 31_500) return 133
  return 135
}

export type Addressee = {
  name: string
  /** Second name line — usually the company. */
  name2?: string
  street: string
  postalCode: string
  /** Name of the post office / town. */
  post: string
  /** ISO 3166 alpha-2. */
  country: string
  phone: string
  email?: string
}

export type ShipmentInput = {
  parcelType: number
  weightGrams: number
  /** Cash on delivery — sent as ODKBN (paid to the IBAN without a UPN) unless `codCode` says ODK. */
  codAmount?: number | null
  /** Označena vrednost (V). */
  declaredValue?: number | null
  services: string[]
  addressee: Addressee
  /** Shown on Pošta tracking (comment2) — the order number. */
  reference: string
  /** International (non-SI) data. */
  invoice?: string
}

const money = (n: number) => Math.round(n * 100) / 100

export type MessageLocale = 'sl' | 'en'

type V = Record<string, string | number>
const MESSAGES: Record<string, { sl: (v: V) => string; en: (v: V) => string }> = {
  weight: { sl: () => 'Vpišite maso paketa (v gramih).', en: () => 'Enter the parcel weight (in grams).' },
  tooHeavy: {
    sl: (v) => `${v.label} sprejme največ ${Number(v.max).toLocaleString('sl-SI')} g.`,
    en: (v) => `${v.label} takes at most ${Number(v.max).toLocaleString('en-GB')} g.`,
  },
  domesticOnly: {
    sl: () => 'MojPaket je samo za Slovenijo — za tujino izberite mednarodni paket.',
    en: () => 'MojPaket is for Slovenia only — choose the international parcel for abroad.',
  },
  needMojPaket: { sl: () => 'Za Slovenijo izberite MojPaket Mini, Midi ali Maxi.', en: () => 'For Slovenia choose MojPaket Mini, Midi or Maxi.' },
  country: { sl: (v) => `Država ${v.country} ni v šifrantu.`, en: (v) => `Country ${v.country} is not in the code list.` },
  name: { sl: () => 'Manjka ime naslovnika.', en: () => 'The addressee name is missing.' },
  street: { sl: () => 'Manjka naslov naslovnika.', en: () => 'The addressee street is missing.' },
  postalCode: { sl: () => 'Manjka poštna številka.', en: () => 'The postal code is missing.' },
  post: { sl: () => 'Manjka naziv pošte.', en: () => 'The post office / town name is missing.' },
  phone: {
    sl: () => 'Manjka telefon naslovnika (Pošta ga potrebuje za obvestila in dostavo).',
    en: () => 'The addressee phone is missing (Pošta needs it for notifications and delivery).',
  },
  postalCodeSi: { sl: () => 'Slovenska poštna številka ima 4 števke.', en: () => 'A Slovenian postal code has 4 digits.' },
  codDomestic: {
    sl: () => 'Odkupnina je nastavljena samo za pošiljke v Sloveniji.',
    en: () => 'Cash on delivery is set up for parcels within Slovenia only.',
  },
  codNegative: { sl: () => 'Znesek odkupnine ne more biti negativen.', en: () => 'The cash-on-delivery amount cannot be negative.' },
  oneTime: { sl: () => 'Izberite največ eno storitev za čas dostave.', en: () => 'Choose at most one delivery-time service.' },
  serviceType: { sl: (v) => `Storitev ${v.code} ni na voljo za ${v.label}.`, en: (v) => `Service ${v.code} is not available for ${v.label}.` },
}

/** Problems that Pošta would reject anyway — checked before calling it, in plain Slovenian (or English). */
export function validateShipment(s: ShipmentInput, locale: MessageLocale = 'sl'): string[] {
  const e: string[] = []
  const say = (key: keyof typeof MESSAGES, v: V = {}) => e.push(MESSAGES[key][locale === 'en' ? 'en' : 'sl'](v))
  const country = String(s.addressee.country || 'SI')
  const domestic = country.toUpperCase() === 'SI'
  const type = PARCEL_TYPES[s.parcelType as keyof typeof PARCEL_TYPES]
  if (!s.weightGrams || s.weightGrams <= 0) say('weight')
  if (type && s.weightGrams > type.maxGrams) say('tooHeavy', { label: type.label, max: type.maxGrams })
  if (!domestic && type) say('domesticOnly')
  if (domestic && !type) say('needMojPaket')
  if (!countryId(country)) say('country', { country })
  if (!s.addressee.name?.trim()) say('name')
  if (!s.addressee.street?.trim()) say('street')
  if (!s.addressee.postalCode?.trim()) say('postalCode')
  if (!s.addressee.post?.trim()) say('post')
  if (!s.addressee.phone?.trim()) say('phone')
  if (domestic && !/^\d{4}$/.test(String(s.addressee.postalCode ?? '').trim())) say('postalCodeSi')
  if (s.codAmount && !domestic) say('codDomestic')
  if (s.codAmount && s.codAmount < 0) say('codNegative')
  if (s.services.filter((c) => EXCLUSIVE_TIME.includes(c)).length > 1) say('oneTime')
  for (const c of s.services) {
    const def = OPTIONAL_SERVICES.find((x) => x.code === c)
    if (def && type && !def.types.includes(s.parcelType)) say('serviceType', { code: c, label: type.label })
  }
  return e
}

/** Phone as Pošta's samples write it: digits, a leading + kept for numbers abroad, 386 → 0 at home. */
export function normalisePhone(raw: string, country: string): string {
  let p = String(raw || '').replace(/[^\d+]/g, '')
  if (String(country || 'SI').toUpperCase() === 'SI') p = p.replace(/^(\+|00)386/, '0')
  return p
}

export type RecordOptions = Partial<Pick<PostaConfig, 'codCode' | 'codIban'>> & {
  /** Position of the record within a submission (1-based). */
  recordNumber?: number
}

/**
 * One eOddajaData record for a single parcel. Pass the config (or just
 * `{ codCode, codIban }`) so cash on delivery knows where to be paid out.
 */
export function buildRecord(s: ShipmentInput, opts: RecordOptions = {}): Record<string, any> {
  const domestic = s.addressee.country.toUpperCase() === 'SI'
  const services: { code: string; amount: number }[] = s.services.map((code) => ({ code, amount: 0 }))
  const codCode = (opts.codCode || 'ODKBN').toUpperCase()
  const cod = s.codAmount && s.codAmount > 0 ? money(s.codAmount) : 0
  if (s.declaredValue && s.declaredValue > 0) services.push({ code: 'V', amount: money(s.declaredValue) })
  if (cod) services.push({ code: codCode, amount: cod })

  return {
    recordNumber: opts.recordNumber ?? 1,
    parcelType: s.parcelType,
    parcels: [
      {
        additionalServices: services.length ? services : null,
        parcelNumber: '',
        weight: Math.round(s.weightGrams),
        volume: 0.0,
        cn23: null,
        international: domestic
          ? null
          : {
              nonDeliveryInstruction: 1,
              categoryType: 5,
              invoice: s.invoice || s.reference,
              importerPhone: s.addressee.phone || null,
              importerEmail: s.addressee.email || null,
            },
      },
    ],
    commonServices: null,
    addressee: {
      addresseeName1: s.addressee.name.trim().slice(0, 60),
      addresseeName2: (s.addressee.name2 || '').trim().slice(0, 60),
      addresseeAddress: s.addressee.street.trim().slice(0, 60),
      addresseePostId: s.addressee.postalCode.trim(),
      addresseePost: s.addressee.post.trim(),
      addresseeCountryId: countryId(s.addressee.country),
      addresseePhone: normalisePhone(s.addressee.phone, s.addressee.country),
      addresseeEmail: s.addressee.email || '',
    },
    upn:
      cod && codCode === 'ODKBN'
        ? {
            UPNtype: 99,
            UPNpurpose1: null,
            UPNpurpose2: null,
            UPNmodel: null,
            UPNreference: s.reference,
            UPNiban: opts.codIban || '',
          }
        : null,
    comment1: '',
    comment2: s.reference,
  }
}

/**
 * Public tracking link, in the form Pošta confirmed (2026-11-11): the customer
 * sees the status without a security code. Only the number changes.
 */
export function trackingUrl(parcelNumber: string, _locale = 'sl'): string {
  return `https://moja.posta.si/tracking?trackingNumber=${encodeURIComponent(parcelNumber)}`
}
