'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useConfig, useDocumentInfo, useTranslation } from '@payloadcms/ui'

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Order screen panel: create the Pošta Slovenije shipment (e-data → tracking
 * number), print the label, e-mail the tracking number, storno. Talks to the
 * endpoints the plugin adds to the collection. After every action the page
 * reloads, so the document form never saves stale tracking fields over fresh
 * ones.
 */

const T = {
  sl: {
    title: 'Pošiljka · Pošta Slovenije',
    testServer: 'testni strežnik',
    popisToday: 'Popis oddanih pošiljk danes ↗',
    emailPreview: 'Predogled e-pošte ↗',
    to: 'na',
    loading: 'Nalagam pošiljko …',
    loadFailed: 'Podatkov o pošiljki ni bilo mogoče naložiti:',
    notConfigured: 'Pošta ni nastavljena — v .env vpišite POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID in POSTA_POGODBA_ID.',
    stillProcessing: 'Pošta podatke še obdeluje. Čez nekaj sekund kliknite »Preveri status«.',
    done: 'Opravljeno.',
    created: 'Pošiljka je ustvarjena. Natisnite spremnico.',
    cancelled: 'Pošiljka je stornirana.',
    gotNumber: 'Številka za sledenje je prejeta.',
    mailSent: 'E-pošta poslana.',
    printFailed: 'Nalepke ni bilo mogoče natisniti:',
    trackingNumber: 'Številka za sledenje',
    typeN: 'vrsta',
    cod: 'odkupnina',
    submitted: 'oddano',
    preparing: 'Pripravljam …',
    print: 'Natisni nalepko',
    sheet: '4× na A4',
    track: 'Sledenje ↗',
    sentOn: '✓ Številka poslana kupcu',
    notSent: 'Kupec številke še ni prejel.',
    resendConfirm: 'Številka je že bila poslana. Pošljem ponovno?',
    sending: 'Pošiljam …',
    resend: 'Pošlji ponovno',
    send: 'Pošlji številko za sledenje kupcu',
    cancelConfirm: (n: string) => `Storniram pošiljko ${n} pri Pošti? Spremnica postane neveljavna.`,
    cancelling: 'Storniram …',
    cancel: 'Storniraj pošiljko',
    processing: 'Pošta podatke še obdeluje',
    checking: 'Preverjam …',
    check: 'Preveri status',
    lastFailed: 'Zadnja oddaja ni uspela:',
    wasCancelled: (n: string, d: string) => `Pošiljka ${n} je bila stornirana ${d}. Lahko ustvarite novo.`,
    manualNumber: 'Ročno vpisana številka za sledenje:',
    parcelType: 'Vrsta pošiljke',
    upTo: 'do',
    weight: 'Masa paketa (g)',
    tooHeavy: (label: string, max: number) => `${label} sprejme največ ${max} g — izberite večjo vrsto.`,
    codBox: 'Odkupnina (po povzetju)',
    codAmount: 'Znesek odkupnine (€)',
    valueBox: 'Označena vrednost',
    value: 'Vrednost (€)',
    codReminder: 'Naročilo je po povzetju — ali naj bo odkupnina vključena?',
    addressee: 'Naslovnik',
    phoneShort: 'tel.',
    missing: 'manjka',
    name: 'Ime in priimek / naziv',
    name2: 'Dodatni naziv (podjetje)',
    street: 'Ulica in hišna številka',
    postalCode: 'Poštna št.',
    post: 'Naziv pošte',
    country: 'Država',
    phone: 'Telefon (za SMS obvestila in kurirja)',
    email: 'E-pošta',
    notify: 'Pošta naj kupca obvešča tudi po e-pošti (SMS gre na telefon)',
    submitting: 'Oddajam na Pošto …',
    create: 'Ustvari pošiljko in spremnico',
    sameDay: 'Podatke oddajte na dan, ko paket predate pošti.',
  },
  en: {
    title: 'Shipment · Pošta Slovenije',
    testServer: 'test server',
    popisToday: 'Today’s handover list (popis) ↗',
    emailPreview: 'E-mail preview ↗',
    to: 'to',
    loading: 'Loading the shipment …',
    loadFailed: 'The shipment data could not be loaded:',
    notConfigured: 'Pošta is not configured — set POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID and POSTA_POGODBA_ID in .env.',
    stillProcessing: 'Pošta is still processing the data. Click “Check status” in a few seconds.',
    done: 'Done.',
    created: 'The shipment is created. Print the label.',
    cancelled: 'The shipment is cancelled.',
    gotNumber: 'The tracking number has arrived.',
    mailSent: 'E-mail sent.',
    printFailed: 'The label could not be printed:',
    trackingNumber: 'Tracking number',
    typeN: 'type',
    cod: 'COD',
    submitted: 'submitted',
    preparing: 'Preparing …',
    print: 'Print label',
    sheet: '4× on A4',
    track: 'Tracking ↗',
    sentOn: '✓ Number sent to the customer',
    notSent: 'The customer has not received the number yet.',
    resendConfirm: 'The number was already sent. Send it again?',
    sending: 'Sending …',
    resend: 'Send again',
    send: 'Send the tracking number to the customer',
    cancelConfirm: (n: string) => `Cancel shipment ${n} at Pošta? The label becomes void.`,
    cancelling: 'Cancelling …',
    cancel: 'Cancel shipment',
    processing: 'Pošta is still processing the data',
    checking: 'Checking …',
    check: 'Check status',
    lastFailed: 'The last submission failed:',
    wasCancelled: (n: string, d: string) => `Shipment ${n} was cancelled ${d}. You can create a new one.`,
    manualNumber: 'Manually entered tracking number:',
    parcelType: 'Parcel type',
    upTo: 'up to',
    weight: 'Parcel weight (g)',
    tooHeavy: (label: string, max: number) => `${label} takes at most ${max} g — choose a larger type.`,
    codBox: 'Cash on delivery',
    codAmount: 'COD amount (€)',
    valueBox: 'Declared value',
    value: 'Value (€)',
    codReminder: 'This order is paid on delivery — should COD be included?',
    addressee: 'Addressee',
    phoneShort: 'tel.',
    missing: 'missing',
    name: 'Name',
    name2: 'Second line (company)',
    street: 'Street and house number',
    postalCode: 'Postal code',
    post: 'Post office / town',
    country: 'Country',
    phone: 'Phone (for SMS notifications and the courier)',
    email: 'E-mail',
    notify: 'Let Pošta notify the customer by e-mail too (SMS goes to the phone)',
    submitting: 'Submitting to Pošta …',
    create: 'Create shipment and label',
    sameDay: 'Submit the data on the day you hand the parcel to Pošta.',
  },
}

/**
 * Built-in look. Two ways to restyle it from your admin CSS:
 *   1. set the --wps-* variables on `.wps` (colours, radius, font);
 *   2. write rules for the `wps-*` classes, prefixed with the class you gave
 *      the panel (`.my-posta.wps .wps-btn { … }`) so they outrank the built-in
 *      ones — or pass `styles: false` and style everything yourself.
 */
const RULES: [string, string][] = [
  ['.wps', '--wps-bg:var(--theme-elevation-50);--wps-border:var(--theme-elevation-150);--wps-radius:4px;--wps-text:var(--theme-text);--wps-muted:var(--theme-elevation-600);--wps-accent:var(--theme-elevation-900);--wps-on-accent:var(--theme-elevation-0);--wps-danger:var(--theme-error-500,#c9302c);--wps-field-bg:var(--theme-input-bg,var(--theme-elevation-0));--wps-field-border:var(--theme-elevation-250);--wps-font:inherit;margin:0 0 28px;padding:18px 20px;border:1px solid var(--wps-border);border-radius:var(--wps-radius);background:var(--wps-bg);color:var(--wps-text);font-family:var(--wps-font);display:flex;flex-direction:column;gap:14px;font-size:14px'],
  ['.wps h4', 'margin:0;font-size:16px;font-weight:700'],
  ['.wps-head', 'display:flex;align-items:center;gap:12px;flex-wrap:wrap'],
  ['.wps-head-links', 'margin-left:auto;display:flex;gap:14px;flex-wrap:wrap'],
  ['.wps-link', 'color:inherit;text-decoration:underline;font-size:13px'],
  ['.wps-badge', 'padding:2px 8px;border-radius:99px;font-size:12px;font-weight:600;background:var(--theme-warning-150,#fde9c0);color:var(--theme-warning-800,#7a4b00)'],
  ['.wps-msg', 'padding:10px 12px;border-radius:var(--wps-radius);border:1px solid var(--theme-elevation-200)'],
  ['.wps-msg-ok', 'border-color:var(--theme-success-400,#3fa873);background:var(--theme-success-100,#e3f6ec)'],
  ['.wps-msg-err', 'border-color:var(--theme-error-400,#d9534f);background:var(--theme-error-100,#fbe6e5)'],
  ['.wps-msg-info', 'border-color:var(--theme-warning-400,#e0a030);background:var(--theme-warning-100,#fdf3dc)'],
  ['.wps-mut', 'margin:0;color:var(--wps-muted);font-size:13px'],
  ['.wps-warn', 'color:var(--wps-danger)'],
  ['.wps-parcel,.wps-form', 'display:flex;flex-direction:column;gap:12px'],
  ['.wps-tn', 'display:flex;flex-direction:column;gap:2px'],
  ['.wps-tn span', 'font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--wps-muted)'],
  ['.wps-tn strong', 'font-size:22px;letter-spacing:.02em'],
  ['.wps-tn small', 'color:var(--wps-muted)'],
  ['.wps-actions', 'display:flex;align-items:center;gap:8px;flex-wrap:wrap'],
  ['.wps-btn', 'display:inline-flex;align-items:center;padding:8px 14px;border:1px solid var(--wps-field-border);border-radius:var(--wps-radius);background:var(--theme-elevation-0);color:var(--wps-text);font:inherit;font-weight:600;cursor:pointer;text-decoration:none;align-self:flex-start'],
  ['.wps-btn:hover', 'border-color:var(--theme-elevation-500)'],
  ['.wps-btn:disabled', 'opacity:.55;cursor:default'],
  ['.wps-primary', 'background:var(--wps-accent);border-color:var(--wps-accent);color:var(--wps-on-accent)'],
  ['.wps-danger', 'border-color:var(--wps-danger);color:var(--wps-danger)'],
  ['.wps-mail', 'display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--wps-border)'],
  ['.wps-mail p', 'margin:0'],
  ['.wps-row', 'display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end'],
  ['.wps-row>label', 'flex:1 1 180px'],
  ['.wps-row>label.wps-narrow', 'flex:0 1 110px'],
  ['.wps label', 'display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600'],
  ['.wps label small', 'font-weight:400;color:var(--wps-muted)'],
  ['.wps label.wps-check', 'flex-direction:row;align-items:center;gap:8px;font-weight:400;flex:0 1 auto'],
  ['.wps input:not([type=checkbox]),.wps select', 'padding:8px 10px;border:1px solid var(--wps-field-border);border-radius:var(--wps-radius);background:var(--wps-field-bg);color:var(--wps-text);font:inherit;font-weight:400;width:100%'],
  ['.wps input[readonly]', 'opacity:.7'],
  ['.wps-services', 'display:flex;flex-direction:column;gap:6px'],
  ['.wps code', 'font-size:12px;padding:1px 5px;border-radius:3px;background:var(--theme-elevation-100)'],
  ['.wps-addr', 'border:1px solid var(--wps-border);border-radius:var(--wps-radius);padding:10px 12px'],
  ['.wps-addr summary', 'cursor:pointer'],
  ['.wps-addr[open] summary', 'margin-bottom:12px'],
  ['.wps-addr .wps-row', 'margin-bottom:10px'],
]
const CSS = RULES.map(([selector, rules]) => `${selector}{${rules}}`).join('\n')

type Tone = 'ok' | 'err' | 'info'

export type PostaPanelProps = {
  /** Extra class on the root element. */
  className?: string
  /** false drops the built-in stylesheet. */
  styles?: boolean
}

export function PostaPanel({ className, styles }: PostaPanelProps = {}) {
  const { id, collectionSlug } = useDocumentInfo()
  const { config } = useConfig()
  const { i18n } = useTranslation()
  const lang: 'sl' | 'en' = String(i18n?.language ?? 'sl').toLowerCase().startsWith('sl') ? 'sl' : 'en'
  const t = T[lang]
  const nf = lang === 'sl' ? 'sl-SI' : 'en-GB'
  const eur = (n: number) => new Intl.NumberFormat(nf, { style: 'currency', currency: 'EUR' }).format(Number(n) || 0)
  const when = (d?: string | null) =>
    d ? new Date(d).toLocaleString(nf, { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

  const base = `${config?.serverURL ?? ''}${config?.routes?.api ?? '/api'}/${collectionSlug}`
  const api = `${base}/${id}/posta`

  const [data, setData] = useState<any>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null)
  const [form, setForm] = useState<any>(null)
  const [codOn, setCodOn] = useState(false)
  const [valueOn, setValueOn] = useState(false)
  /** Recipient box: opens by itself only when something is missing at load, then stays as the user leaves it. */
  const [addrOpen, setAddrOpen] = useState(false)
  const [printing, setPrinting] = useState(false)

  const load = useCallback(async () => {
    if (!id || !collectionSlug) return
    try {
      const r = await fetch(api, { credentials: 'include' })
      const d = await r.json()
      if (!r.ok) throw new Error(d?.error || r.statusText)
      setData(d)
      if (d.defaults) {
        setForm(d.defaults)
        setCodOn(Number(d.defaults.codAmount) > 0)
        setAddrOpen(!d.defaults.addressee.phone || !d.defaults.addressee.post)
        setValueOn(false)
      }
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }, [api, id, collectionSlug])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (key: string, url: string, init: RequestInit = {}, okText?: string) => {
    setBusy(key)
    setMsg(null)
    try {
      const r = await fetch(url, { credentials: 'include', ...init })
      const d = await r.json().catch(() => ({}))
      if (r.status === 202) {
        setMsg({ tone: 'info', text: d.warning || t.stillProcessing })
        setTimeout(() => window.location.reload(), 1500)
        return
      }
      if (!r.ok) throw new Error(d?.error || r.statusText)
      setMsg({ tone: 'ok', text: okText || t.done })
      setTimeout(() => window.location.reload(), 900)
    } catch (e) {
      setMsg({ tone: 'err', text: (e as Error).message })
      void load()
    } finally {
      setBusy('')
    }
  }

  /**
   * One click → the browser's print dialog with the label, no new tab: the PDF
   * loads in a hidden iframe and prints from there. If the browser blocks
   * printing from the frame, the PDF opens in a new tab instead.
   */
  const printPdf = async (url: string) => {
    setPrinting(true)
    setMsg(null)
    try {
      const r = await fetch(url, { credentials: 'include' })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        throw new Error(d?.error || r.statusText)
      }
      const blobUrl = URL.createObjectURL(await r.blob())
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
      frame.src = blobUrl
      frame.onload = () =>
        setTimeout(() => {
          try {
            frame.contentWindow?.focus()
            frame.contentWindow?.print()
          } catch {
            window.open(blobUrl, '_blank')
          }
          setTimeout(() => {
            frame.remove()
            URL.revokeObjectURL(blobUrl)
          }, 60_000)
        }, 400)
      document.body.appendChild(frame)
    } catch (e) {
      setMsg({ tone: 'err', text: `${t.printFailed} ${(e as Error).message}` })
    } finally {
      setPrinting(false)
    }
  }

  const types: any[] = data?.types ?? []
  const chosenType = useMemo(() => types.find((x) => x.id === Number(form?.parcelType)), [types, form?.parcelType])

  // A new, unsaved order has no id yet — nothing to ship.
  if (!id) return null

  const shell = (children: React.ReactNode) => (
    <section className={className ? `wps ${className}` : 'wps'}>
      {styles !== false && <style>{CSS}</style>}
      {children}
    </section>
  )

  if (loadError) {
    return shell(
      <div className="wps-msg wps-msg-err">
        {t.loadFailed} {loadError}
      </div>,
    )
  }
  if (!data) return shell(<p className="wps-mut">{t.loading}</p>)

  const state = data.state ?? {}
  const p = state.posta ?? {}
  const hasParcel = Boolean(state.trackingNumber) && p.status === 'ok'
  const fmt = String(data.labelFormat || 'a5')
  const recipient: string = data.defaults?.addressee?.email ?? ''
  const today = new Date().toISOString().slice(0, 10)
  const head = (
    <div className="wps-head">
      <h4>{t.title}</h4>
      {data.configured && data.test && <span className="wps-badge">{t.testServer}</span>}
      <span className="wps-head-links">
        {data.canPreviewEmail && (
          <a className="wps-link" href={`${api}/email-preview`} target="_blank" rel="noreferrer">
            {t.emailPreview}
          </a>
        )}
        {data.configured && (
          <a className="wps-link" href={`${base}/posta/popis?date=${today}`} target="_blank" rel="noreferrer">
            {t.popisToday}
          </a>
        )}
      </span>
    </div>
  )
  const note = msg && <div className={`wps-msg wps-msg-${msg.tone}`}>{msg.text}</div>

  if (!data.configured) {
    return shell(
      <>
        {head}
        <p className="wps-mut">{t.notConfigured}</p>
      </>,
    )
  }

  if (hasParcel) {
    return shell(
      <>
        {head}
        {note}
        <div className="wps-parcel">
          <div className="wps-tn">
            <span>{t.trackingNumber}</span>
            <strong>{state.trackingNumber}</strong>
            <small>
              {types.find((x) => x.id === p.parcelType)?.label ?? `${t.typeN} ${p.parcelType}`} · {p.weightGrams} g
              {p.codAmount > 0 ? ` · ${t.cod} ${eur(p.codAmount)}` : ''}
              {p.services ? ` · ${p.services}` : ''} · {t.submitted} {when(p.submittedAt)}
            </small>
          </div>
          <div className="wps-actions">
            <button type="button" className="wps-btn wps-primary" disabled={printing} onClick={() => printPdf(`${api}/label?format=${fmt}`)}>
              {printing ? t.preparing : `${t.print} (${fmt.toUpperCase()})`}
            </button>
            <a className="wps-btn" href={`${api}/label?format=a5`} target="_blank" rel="noreferrer">
              PDF A5
            </a>
            <a className="wps-btn" href={`${api}/label?format=a6`} target="_blank" rel="noreferrer">
              A6
            </a>
            <a className="wps-btn" href={`${api}/label?format=a4`} target="_blank" rel="noreferrer">
              {t.sheet}
            </a>
            {state.trackingUrl && (
              <a className="wps-btn" href={state.trackingUrl} target="_blank" rel="noreferrer">
                {t.track}
              </a>
            )}
          </div>
          {data.canSendTracking && (
            <div className="wps-mail">
              {state.trackingEmailSentAt ? (
                <p>
                  {t.sentOn} {when(state.trackingEmailSentAt)}
                  {recipient ? ` ${t.to} ${recipient}` : ''}.
                </p>
              ) : (
                <p className="wps-mut">{t.notSent}</p>
              )}
              <button
                type="button"
                className={`wps-btn ${state.trackingEmailSentAt ? '' : 'wps-primary'}`}
                disabled={!!busy}
                onClick={() =>
                  (!state.trackingEmailSentAt || window.confirm(t.resendConfirm)) &&
                  act('mail', `${api}/send-tracking`, { method: 'POST' }, data.trackingSentMessage || t.mailSent)
                }
              >
                {busy === 'mail' ? t.sending : state.trackingEmailSentAt ? t.resend : t.send}
              </button>
              {data.trackingNote && <p className="wps-mut">{data.trackingNote}</p>}
            </div>
          )}
          <button
            type="button"
            className="wps-btn wps-danger"
            disabled={!!busy}
            onClick={() => window.confirm(t.cancelConfirm(state.trackingNumber)) && act('cancel', `${api}/cancel`, { method: 'POST' }, t.cancelled)}
          >
            {busy === 'cancel' ? t.cancelling : t.cancel}
          </button>
        </div>
      </>,
    )
  }

  if (p.status === 'processing') {
    return shell(
      <>
        {head}
        {note}
        <div className="wps-parcel">
          <p className="wps-mut">
            {t.processing} ({t.submitted} {when(p.submittedAt)}).
          </p>
          <button type="button" className="wps-btn wps-primary" disabled={!!busy} onClick={() => act('refresh', `${api}/refresh`, { method: 'POST' }, t.gotNumber)}>
            {busy === 'refresh' ? t.checking : t.check}
          </button>
        </div>
      </>,
    )
  }

  if (!form) return shell(head)

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }))
  const setA = (k: string, v: any) => setForm((f: any) => ({ ...f, addressee: { ...f.addressee, [k]: v } }))
  const domestic = String(form.addressee.country).toUpperCase() === 'SI'
  const services = (data.services as any[]).filter((s) => s.types.includes(Number(form.parcelType)))
  const toggleService = (code: string) =>
    setForm((f: any) => ({ ...f, services: f.services.includes(code) ? f.services.filter((c: string) => c !== code) : [...f.services, code] }))

  const create = () =>
    act(
      'create',
      api,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          codAmount: codOn ? Number(form.codAmount) : 0,
          declaredValue: valueOn ? Number(form.declaredValue) : 0,
        }),
      },
      t.created,
    )

  return shell(
    <>
      {head}
      {note}
      <div className="wps-form">
        {p.status === 'error' && p.error && (
          <div className="wps-msg wps-msg-err">
            {t.lastFailed} {p.error}
          </div>
        )}
        {p.status === 'cancelled' && <p className="wps-mut">{t.wasCancelled(p.cancelledNumber, when(p.cancelledAt))}</p>}
        {state.trackingNumber && p.status !== 'ok' && (
          <p className="wps-mut">
            {t.manualNumber} {state.trackingNumber}
          </p>
        )}

        <div className="wps-row">
          <label>
            {t.parcelType}
            <select value={form.parcelType} onChange={(e) => set('parcelType', Number(e.target.value))}>
              {types
                .filter((x) => x.domestic === domestic)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label} ({t.upTo} {(x.maxGrams / 1000).toLocaleString(nf)} kg)
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t.weight}
            <input type="number" min={1} value={form.weightGrams} onChange={(e) => set('weightGrams', Number(e.target.value))} />
            {data.weightNote && <small>{data.weightNote}</small>}
          </label>
        </div>
        {chosenType && form.weightGrams > chosenType.maxGrams && (
          <div className="wps-msg wps-msg-err">{t.tooHeavy(chosenType.label, chosenType.maxGrams)}</div>
        )}

        <div className="wps-row">
          <label className="wps-check">
            <input type="checkbox" checked={codOn} disabled={!domestic} onChange={(e) => setCodOn(e.target.checked)} />
            {t.codBox}
          </label>
          {codOn && (
            <label>
              {t.codAmount}
              <input type="number" step="0.01" min={0} value={form.codAmount} onChange={(e) => set('codAmount', e.target.value)} />
            </label>
          )}
          <label className="wps-check">
            <input type="checkbox" checked={valueOn} onChange={(e) => setValueOn(e.target.checked)} />
            {t.valueBox}
          </label>
          {valueOn && (
            <label>
              {t.value}
              <input type="number" step="0.01" min={0} value={form.declaredValue} onChange={(e) => set('declaredValue', e.target.value)} />
            </label>
          )}
        </div>
        {data.payOnDelivery && !codOn && domestic && <div className="wps-msg wps-msg-info">{t.codReminder}</div>}

        {services.length > 0 && (
          <div className="wps-services">
            {services.map((s) => (
              <label key={s.code} className="wps-check">
                <input type="checkbox" checked={form.services.includes(s.code)} onChange={() => toggleService(s.code)} />
                {s.label} <code>{s.code}</code>
              </label>
            ))}
          </div>
        )}

        <details className="wps-addr" open={addrOpen} onToggle={(e) => setAddrOpen((e.target as HTMLDetailsElement).open)}>
          <summary>
            {t.addressee}: {form.addressee.name}, {form.addressee.street}, {form.addressee.postalCode} {form.addressee.post} · {t.phoneShort}{' '}
            {form.addressee.phone || <b className="wps-warn">{t.missing}</b>}
          </summary>
          <div className="wps-row">
            <label>
              {t.name}
              <input value={form.addressee.name} onChange={(e) => setA('name', e.target.value)} />
            </label>
            <label>
              {t.name2}
              <input value={form.addressee.name2} onChange={(e) => setA('name2', e.target.value)} />
            </label>
          </div>
          <div className="wps-row">
            <label>
              {t.street}
              <input value={form.addressee.street} onChange={(e) => setA('street', e.target.value)} />
            </label>
            <label className="wps-narrow">
              {t.postalCode}
              <input value={form.addressee.postalCode} onChange={(e) => setA('postalCode', e.target.value)} />
            </label>
            <label>
              {t.post}
              <input value={form.addressee.post} onChange={(e) => setA('post', e.target.value)} />
            </label>
            <label className="wps-narrow">
              {t.country}
              <input value={form.addressee.country} readOnly />
            </label>
          </div>
          <div className="wps-row">
            <label>
              {t.phone}
              <input value={form.addressee.phone} onChange={(e) => setA('phone', e.target.value)} />
            </label>
            <label>
              {t.email}
              <input value={form.addressee.email} onChange={(e) => setA('email', e.target.value)} />
            </label>
          </div>
        </details>
        <label className="wps-check">
          <input type="checkbox" checked={form.notifyEmail} onChange={(e) => set('notifyEmail', e.target.checked)} />
          {t.notify}
        </label>

        <div className="wps-actions">
          <button type="button" className="wps-btn wps-primary" disabled={!!busy} onClick={create}>
            {busy === 'create' ? t.submitting : t.create}
          </button>
          <span className="wps-mut">{t.sameDay}</span>
        </div>
      </div>
    </>,
  )
}

export default PostaPanel
