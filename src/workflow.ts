import { deleteParcel, getGuid, PENDING_CODES, postData, waitForStatus, type ProcessStatus } from './client'
import type { PostaConfig } from './config'
import { PostaError } from './errors'
import { buildRecord, trackingUrl, validateShipment, type MessageLocale, type ShipmentInput } from './shipment'

export type ShipmentParcel = { recordNumber: number; trackingNumber: string; trackingUrl: string }

export type ShipmentResult = {
  /** Submission token — keep it: labels, storno and the popis all need it. */
  guid: string
  /**
   * ok          processed, `parcels` hold the tracking numbers
   * processing  Pošta has not finished yet — call `refreshShipment(cfg, guid)` later
   * error       Pošta refused the data, see `error`
   */
  state: 'ok' | 'processing' | 'error'
  parcels: ShipmentParcel[]
  /** First parcel's number — the one you want for a single-parcel shipment. */
  trackingNumber?: string
  trackingUrl?: string
  /** Number of the popis oddanih pošiljk. */
  processNumber?: number
  error?: string
  status: ProcessStatus
}

export class PostaValidationError extends PostaError {
  problems: string[]

  constructor(problems: string[]) {
    super(problems.join(' '))
    this.name = 'PostaValidationError'
    this.problems = problems
  }
}

/** Human-readable reason for a ProcessStatus that is neither OK nor pending. */
export function statusError(st: ProcessStatus, locale: MessageLocale = 'sl'): string {
  const en = locale === 'en'
  const lines = st.errors.map((e) => (en ? e.en || e.sl : e.sl || e.en)).filter(Boolean)
  const lead =
    st.resultCode === 7
      ? en ? 'Errors in the customs data (CN23). ' : 'Napake v carinskih podatkih (CN23). '
      : st.resultCode === 5
        ? en ? 'Pošta refused the data. ' : 'Pošta je zavrnila podatke. '
        : ''
  return lead + (lines.join(' · ') || (en ? `Processing status ${st.resultCode}.` : `Status obdelave ${st.resultCode}.`))
}

/** Turn a ProcessStatus into a ShipmentResult. */
export function interpretStatus(guid: string, st: ProcessStatus, locale: MessageLocale = 'sl'): ShipmentResult {
  const base = { guid, status: st, processNumber: st.processNumber }
  if (st.resultCode === 3 && st.parcels[0]?.parcelNumber) {
    const parcels = st.parcels
      .filter((p) => p.parcelNumber)
      .map((p) => ({ recordNumber: p.recordNumber, trackingNumber: p.parcelNumber, trackingUrl: trackingUrl(p.parcelNumber) }))
    return { ...base, state: 'ok', parcels, trackingNumber: parcels[0].trackingNumber, trackingUrl: parcels[0].trackingUrl }
  }
  if (PENDING_CODES.includes(st.resultCode)) return { ...base, state: 'processing', parcels: [] }
  return { ...base, state: 'error', parcels: [], error: statusError(st, locale) }
}

export type CreateOptions = {
  /** How long to wait for Pošta to process the data before returning `processing`. Default 25 s. */
  waitMs?: number
  /** Skip the local checks (Pošta still validates). */
  skipValidation?: boolean
  locale?: MessageLocale
  /** Called right after C_PostData succeeded, before polling — the moment to persist the guid. */
  onSubmitted?: (guid: string) => void | Promise<void>
}

/**
 * The whole flow in one call: validate → R_GetGuid → C_PostData → poll R_GetStatus.
 *
 * Pass one shipment, or several to send them in ONE submission (that is how a
 * VEČ KOS series is made: 2+ Midi/Maxi parcels with an identical addressee).
 * Throws PostaValidationError for local problems and PostaError when the
 * service cannot be reached or refuses the call; a refusal of the *data* comes
 * back as `state: 'error'`.
 */
export async function createShipment(
  cfg: PostaConfig,
  input: ShipmentInput | ShipmentInput[],
  opts: CreateOptions = {},
): Promise<ShipmentResult> {
  const inputs = Array.isArray(input) ? input : [input]
  if (!inputs.length) throw new PostaValidationError(['No shipments given.'])
  if (!opts.skipValidation) {
    const problems = inputs.flatMap((s, i) =>
      validateShipment(s, opts.locale).map((p) => (inputs.length > 1 ? `#${i + 1}: ${p}` : p)),
    )
    if (problems.length) throw new PostaValidationError(problems)
  }
  const guid = await getGuid(cfg)
  await postData(
    cfg,
    guid,
    inputs.map((s, i) => buildRecord(s, { codCode: cfg.codCode, codIban: cfg.codIban, recordNumber: i + 1 })),
  )
  await opts.onSubmitted?.(guid)
  const st = await waitForStatus(cfg, guid, opts.waitMs ?? 25_000)
  return interpretStatus(guid, st, opts.locale)
}

/** Ask again about a submission that was still `processing`. */
export async function refreshShipment(
  cfg: PostaConfig,
  guid: string,
  opts: { waitMs?: number; locale?: MessageLocale } = {},
): Promise<ShipmentResult> {
  return interpretStatus(guid, await waitForStatus(cfg, guid, opts.waitMs ?? 10_000), opts.locale)
}

/** Storno of one parcel. After it the label is void; create a new shipment if needed. */
export async function cancelShipment(cfg: PostaConfig, guid: string, trackingNumber: string): Promise<void> {
  await deleteParcel(cfg, guid, trackingNumber)
}
