import type { PayloadRequest } from 'payload'
import type { MessageLocale } from '../index'

const M = {
  forbidden: { sl: 'Dostop samo za osebje.', en: 'Staff only.' },
  notConfigured: {
    sl: 'Pošta ni nastavljena: manjkajo POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID, POSTA_POGODBA_ID.',
    en: 'Pošta is not configured: POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID, POSTA_POGODBA_ID are missing.',
  },
  noOrder: { sl: 'Naročilo ne obstaja.', en: 'The order does not exist.' },
  exists: {
    sl: 'Pošiljka že obstaja ({n}). Za novo jo najprej stornirajte.',
    en: 'A shipment already exists ({n}). Cancel it first to create a new one.',
  },
  stillProcessing: {
    sl: 'Prejšnja oddaja se še obdeluje — kliknite »Preveri status«.',
    en: 'The previous submission is still being processed — click “Check status”.',
  },
  noSubmission: { sl: 'Za to naročilo še ni oddaje na Pošto.', en: 'Nothing has been submitted to Pošta for this order yet.' },
  noParcel: { sl: 'Naročilo še nima Poštne pošiljke.', en: 'The order has no Pošta shipment yet.' },
  refused: { sl: 'Pošta je zavrnila pošiljko.', en: 'Pošta refused the shipment.' },
  connection: { sl: 'Povezava s Pošto ni uspela: {n}', en: 'Could not reach Pošta: {n}' },
  badDate: { sl: 'Datum mora biti v obliki LLLL-MM-DD.', en: 'The date must be YYYY-MM-DD.' },
  noneThatDay: { sl: 'Za {n} ni oddanih pošiljk.', en: 'No shipments were submitted on {n}.' },
  noTracking: { sl: 'Naročilo še nima številke za sledenje.', en: 'The order has no tracking number yet.' },
  noSendTracking: { sl: 'Pošiljanje številke za sledenje ni nastavljeno.', en: 'Sending the tracking number is not set up.' },
  noRecipient: { sl: 'Naročilo nima e-pošte kupca.', en: 'The order has no customer e-mail.' },
  mailFailed: { sl: 'E-pošte ni bilo mogoče poslati: {n}', en: 'The e-mail could not be sent: {n}' },
} as const

export type MessageKey = keyof typeof M

export const msg = (locale: MessageLocale, key: MessageKey, n: string | number = '') => M[key][locale].replace('{n}', String(n))

/** Slovenian when the admin runs in Slovenian, English otherwise — unless forced. */
export function localeOf(req: PayloadRequest, forced: 'auto' | 'sl' | 'en'): MessageLocale {
  if (forced === 'sl' || forced === 'en') return forced
  const lang = String((req as any)?.i18n?.language ?? 'sl').toLowerCase() // eslint-disable-line @typescript-eslint/no-explicit-any
  return lang.startsWith('sl') ? 'sl' : 'en'
}
