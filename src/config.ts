import type { LabelFormat } from './labels'

export const TEST_API_URL = 'https://tstePortal.posta.si/Services/eSpremnica.Provider/WebApi/api/'
export const PRODUCTION_API_URL = 'https://ePortal.posta.si/Services/eSpremnica.Provider/WebApi/api/'

/**
 * Everything the client needs. Build it with `createConfig()` (explicit values)
 * or `configFromEnv()` (POSTA_* variables); the functions never read
 * `process.env` themselves.
 */
export type PostaConfig = {
  baseUrl: string
  user: string
  pass: string
  auth: { KomitentId: number; PogodbaId: number; PodruznicaId: number; PostaId: string }
  /** true = Pošta's test server (tstePortal). */
  test: boolean
  /** Service code for cash on delivery: ODKBN (paid to `codIban`, no UPN form) or ODK. */
  codCode: string
  /** The sender's IBAN that ODKBN is paid out to. */
  codIban: string
  /** Parcel type id for parcels abroad (not part of the MojPaket contract list — confirm with Pošta). */
  intlParcelType: number
  /** Default label format. */
  labelFormat: LabelFormat
  /** Margin around the label on an A5 page, in mm. */
  a5MarginMm: number
  /** Timeout of a single HTTP call, in ms. */
  timeoutMs: number
  /** Replace the global fetch (tests, proxies). */
  fetch?: typeof fetch
}

export type PostaOptions = {
  user: string
  pass: string
  komitentId: number
  pogodbaId: number
  podruznicaId?: number
  /** PostaId in the Authentication block. Default '7773' — use the value from Pošta's instructions for your contract. */
  postaId?: string
  /** 'test' (default) or 'production'. */
  env?: 'test' | 'production'
  /** Override the service URL (otherwise chosen by `env`). */
  apiUrl?: string
  codCode?: string
  codIban?: string
  intlParcelType?: number
  labelFormat?: LabelFormat
  a5MarginMm?: number
  timeoutMs?: number
  fetch?: typeof fetch
}

const isLabelFormat = (v: unknown): v is LabelFormat => v === 'a5' || v === 'a6' || v === 'a4'

export function createConfig(o: PostaOptions): PostaConfig {
  if (!o.user || !o.pass) throw new Error('posta-slovenije: user and pass are required.')
  if (!Number(o.komitentId) || !Number(o.pogodbaId)) throw new Error('posta-slovenije: komitentId and pogodbaId are required.')
  const test = (o.env ?? 'test') !== 'production'
  const baseUrl = o.apiUrl || (test ? TEST_API_URL : PRODUCTION_API_URL)
  const margin = Number(o.a5MarginMm)
  return {
    baseUrl: baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`,
    user: o.user,
    pass: o.pass,
    test,
    auth: {
      KomitentId: Number(o.komitentId),
      PogodbaId: Number(o.pogodbaId),
      PodruznicaId: Number(o.podruznicaId) || 0,
      PostaId: String(o.postaId || '7773'),
    },
    codCode: (o.codCode || 'ODKBN').toUpperCase(),
    codIban: o.codIban || '',
    intlParcelType: Number(o.intlParcelType) || 107,
    labelFormat: isLabelFormat(o.labelFormat) ? o.labelFormat : 'a5',
    a5MarginMm: o.a5MarginMm == null || Number.isNaN(margin) ? 3 : margin,
    timeoutMs: Number(o.timeoutMs) || 30_000,
    fetch: o.fetch,
  }
}

type Env = Record<string, string | undefined>

/**
 * Config from POSTA_* environment variables (see .env.example). Returns null
 * when the four required ones (POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID,
 * POSTA_POGODBA_ID) are not all set, so callers can show "not configured".
 */
export function configFromEnv(env: Env = process.env): PostaConfig | null {
  const user = env.POSTA_USER
  const pass = env.POSTA_PASS
  const komitentId = Number(env.POSTA_KOMITENT_ID)
  const pogodbaId = Number(env.POSTA_POGODBA_ID)
  if (!user || !pass || !komitentId || !pogodbaId) return null
  return createConfig({
    user,
    pass,
    komitentId,
    pogodbaId,
    podruznicaId: Number(env.POSTA_PODRUZNICA_ID) || 0,
    postaId: env.POSTA_POSTA_ID,
    env: (env.POSTA_ENV || 'test') === 'production' ? 'production' : 'test',
    apiUrl: env.POSTA_API_URL,
    codCode: env.POSTA_COD_CODE,
    codIban: env.POSTA_COD_IBAN,
    intlParcelType: Number(env.POSTA_INTL_PARCEL_TYPE) || undefined,
    labelFormat: env.POSTA_LABEL_FORMAT as LabelFormat | undefined,
    a5MarginMm: env.POSTA_A5_MARGIN_MM == null || env.POSTA_A5_MARGIN_MM === '' ? undefined : Number(env.POSTA_A5_MARGIN_MM),
    timeoutMs: Number(env.POSTA_TIMEOUT_MS) || undefined,
  })
}
