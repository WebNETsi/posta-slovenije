// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/* eslint-disable @typescript-eslint/no-explicit-any */

let language = 'sl'
vi.mock('@payloadcms/ui', () => ({
  useDocumentInfo: () => ({ id: 7, collectionSlug: 'orders' }),
  useConfig: () => ({ config: { serverURL: '', routes: { api: '/api' } } }),
  useTranslation: () => ({ i18n: { language } }),
}))

import { PostaPanel } from '../src/payload/client'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const summary = (over: any = {}) => ({
  configured: true,
  test: true,
  canSendTracking: false,
  labelFormat: 'a5',
  payOnDelivery: true,
  weightNote: 'Izdelki 2250 g + embalaža',
  state: { id: 7, trackingNumber: '', trackingUrl: '', trackingEmailSentAt: null, posta: null },
  types: [
    { id: 138, label: 'MojPaket Mini', maxGrams: 500, domestic: true },
    { id: 133, label: 'MojPaket Midi', maxGrams: 31500, domestic: true },
    { id: 107, label: 'Paket – mednarodni', maxGrams: 30000, domestic: false },
  ],
  services: [
    { code: 'D+1', label: 'Garancija dostave naslednji dan', types: [138, 133] },
    { code: 'DOB', label: 'Dobavnica (vrne se potrjena)', types: [135] },
  ],
  defaults: {
    parcelType: 133, weightGrams: 2400, codAmount: 59.9, declaredValue: 0, services: [], notifyEmail: true,
    addressee: { name: 'Janez Novak', name2: '', street: 'Prešernova ulica 12', postalCode: '4000', post: 'Kranj', country: 'SI', phone: '041111222', email: 'janez@example.com' },
  },
  ...over,
})

let root: Root
let host: HTMLDivElement
const requests: { url: string; init?: RequestInit }[] = []

async function mount(data: any, post: (url: string) => { status: number; body: any } = () => ({ status: 200, body: { ok: true } })) {
  requests.length = 0
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    requests.push({ url, init })
    const r = init?.method === 'POST' ? post(url) : { status: 200, body: data }
    return new Response(JSON.stringify(r.body), { status: r.status })
  })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<PostaPanel />)
  })
  await act(async () => {})
}

const text = () => host.textContent ?? ''
const button = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label)) as HTMLButtonElement

beforeEach(() => {
  language = 'sl'
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

describe('PostaPanel', () => {
  it('shows the form with the order\'s defaults and only the services for the chosen type', async () => {
    await mount(summary())
    expect(requests[0].url).toBe('/api/orders/7/posta')
    expect(text()).toContain('Pošiljka · Pošta Slovenije')
    expect(text()).toContain('testni strežnik')
    expect(text()).toContain('Naslovnik: Janez Novak, Prešernova ulica 12, 4000 Kranj')
    expect(text()).toContain('Izdelki 2250 g + embalaža')
    expect(text()).toContain('Garancija dostave naslednji dan')
    expect(text()).not.toContain('Dobavnica')
    // Domestic order: the international type is not offered.
    expect([...host.querySelectorAll('option')].map((o) => o.value)).toEqual(['138', '133'])
    expect((host.querySelector('a.wps-link') as HTMLAnchorElement).getAttribute('href')).toMatch(/^\/api\/orders\/posta\/popis\?date=\d{4}-\d\d-\d\d$/)
  })

  it('submits the form: COD ticked from the default, declared value off', async () => {
    await mount(summary())
    await act(async () => {
      button('Ustvari pošiljko in spremnico').click()
    })
    const post = requests.find((r) => r.init?.method === 'POST')!
    expect(post.url).toBe('/api/orders/7/posta')
    expect(JSON.parse(String(post.init!.body))).toMatchObject({ parcelType: 133, weightGrams: 2400, codAmount: 59.9, declaredValue: 0, notifyEmail: true })
    expect(text()).toContain('Pošiljka je ustvarjena. Natisnite spremnico.')
  })

  it('shows Pošta\'s refusal and keeps the form', async () => {
    await mount(summary(), () => ({ status: 422, body: { error: 'Napačna pošta naslovnika' } }))
    await act(async () => {
      button('Ustvari pošiljko').click()
    })
    await act(async () => {})
    expect(text()).toContain('Napačna pošta naslovnika')
    expect(button('Ustvari pošiljko')).toBeTruthy()
  })

  it('reminds about COD when the order is pay-on-delivery but COD is off', async () => {
    await mount(summary({ defaults: { ...summary().defaults, codAmount: 0 } }))
    expect(text()).toContain('Naročilo je po povzetju — ali naj bo odkupnina vključena?')
  })

  it('with a shipment: tracking number, label links, storno — and the mail button only when enabled', async () => {
    const state = {
      id: 7, trackingNumber: 'CE000000007SI', trackingUrl: 'https://moja.posta.si/tracking?trackingNumber=CE000000007SI', trackingEmailSentAt: null,
      posta: { status: 'ok', guid: 'G', parcelType: 133, weightGrams: 2400, codAmount: 59.9, services: 'D+1', submittedAt: '2026-11-10T09:00:00.000Z' },
    }
    await mount(summary({ state }))
    expect(text()).toContain('CE000000007SI')
    expect(text()).toContain('MojPaket Midi · 2400 g')
    expect(button('Natisni nalepko (A5)')).toBeTruthy()
    expect([...host.querySelectorAll('a.wps-btn')].map((a) => a.getAttribute('href'))).toEqual([
      '/api/orders/7/posta/label?format=a5', '/api/orders/7/posta/label?format=a6', '/api/orders/7/posta/label?format=a4', state.trackingUrl,
    ])
    expect(button('Storniraj pošiljko')).toBeTruthy()
    expect(button('Pošlji številko za sledenje kupcu')).toBeUndefined()
    act(() => root.unmount())

    await mount(summary({ state, canSendTracking: true }))
    await act(async () => {
      button('Pošlji številko za sledenje kupcu').click()
    })
    expect(requests.at(-1)!.url).toBe('/api/orders/7/posta/send-tracking')
  })

  it('processing and not-configured states', async () => {
    await mount(summary({ state: { ...summary().state, posta: { status: 'processing', submittedAt: '2026-11-10T09:00:00.000Z' } } }))
    expect(button('Preveri status')).toBeTruthy()
    act(() => root.unmount())
    await mount({ configured: false, test: true, state: summary().state, canSendTracking: false })
    expect(text()).toContain('Pošta ni nastavljena')
    expect(host.querySelector('button')).toBeNull()
  })

  it('speaks English when the admin does', async () => {
    language = 'en'
    await mount(summary())
    expect(text()).toContain('Shipment · Pošta Slovenije')
    expect(button('Create shipment and label')).toBeTruthy()
  })

  it('theming: extra class, optional stylesheet, e-mail preview link and notes from the server', async () => {
    const state = { id: 7, trackingNumber: 'CE1SI', trackingUrl: '', trackingEmailSentAt: '2026-11-10T10:00:00.000Z', posta: { status: 'ok', guid: 'G', parcelType: 133, weightGrams: 100 } }
    const data = summary({ state, canSendTracking: true, canPreviewEmail: true, trackingNote: 'Status se nastavi sam.', trackingSentMessage: 'Poslano, naročilo je odposlano.' })
    requests.length = 0
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      requests.push({ url, init })
      return new Response(JSON.stringify(init?.method === 'POST' ? { ok: true } : data), { status: 200 })
    })
    vi.stubGlobal('confirm', () => true)
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    await act(async () => {
      root.render(<PostaPanel className="ao-posta" styles={false} />)
    })
    await act(async () => {})
    expect(host.querySelector('section')!.className).toBe('wps ao-posta')
    expect(host.querySelector('style')).toBeNull()
    expect([...host.querySelectorAll('a.wps-link')].map((a) => a.getAttribute('href'))[0]).toBe('/api/orders/7/posta/email-preview')
    expect(text()).toContain('Status se nastavi sam.')
    expect(text()).toContain('na janez@example.com')
    await act(async () => {
      button('Pošlji ponovno').click()
    })
    expect(text()).toContain('Poslano, naročilo je odposlano.')
  })
})
