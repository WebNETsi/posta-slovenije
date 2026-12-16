import type { Field } from 'payload'
import type { PostaFieldNames, PostaPanelOptions } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */

export const PANEL_COMPONENT = '@webnet/posta-slovenije/payload/client#PostaPanel'

const dt = { date: { pickerAppearance: 'dayAndTime' as const } }

/**
 * The group that stores a submission. Written by the endpoints, read-only in
 * the admin. `status` is processing | ok | error | cancelled — text on purpose:
 * a select would be a Postgres enum and a migration every time it changes.
 */
export const postaGroupField = (name = 'posta'): Field => ({
  name,
  type: 'group',
  label: { sl: 'Pošta Slovenije', en: 'Pošta Slovenije' },
  admin: { readOnly: true },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'status', type: 'text', label: { sl: 'Stanje oddaje', en: 'Submission state' }, admin: { width: '25%' } },
        { name: 'parcelType', type: 'number', label: { sl: 'Vrsta pošiljke', en: 'Parcel type' }, admin: { width: '25%' } },
        { name: 'weightGrams', type: 'number', label: { sl: 'Masa (g)', en: 'Weight (g)' }, admin: { width: '25%' } },
        { name: 'test', type: 'checkbox', label: { sl: 'Testni strežnik', en: 'Test server' }, admin: { width: '25%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'codAmount', type: 'number', label: { sl: 'Odkupnina (€)', en: 'COD (€)' }, admin: { width: '25%' } },
        { name: 'declaredValue', type: 'number', label: { sl: 'Označena vrednost (€)', en: 'Declared value (€)' }, admin: { width: '25%' } },
        { name: 'services', type: 'text', label: { sl: 'Storitve', en: 'Services' }, admin: { width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'guid', type: 'text', label: { sl: 'Žeton oddaje (GUID)', en: 'Submission GUID' }, admin: { width: '50%' } },
        { name: 'processNumber', type: 'number', label: { sl: 'Št. oddajnega popisa', en: 'Process number' }, admin: { width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'submittedAt', type: 'date', label: { sl: 'Oddano', en: 'Submitted' }, admin: { width: '33%', ...dt } },
        { name: 'labelPrintedAt', type: 'date', label: { sl: 'Spremnica natisnjena', en: 'Label printed' }, admin: { width: '33%', ...dt } },
        { name: 'cancelledAt', type: 'date', label: { sl: 'Stornirano', en: 'Cancelled' }, admin: { width: '34%', ...dt } },
      ],
    },
    { name: 'cancelledNumber', type: 'text', label: { sl: 'Stornirana številka', en: 'Cancelled number' } },
    { name: 'error', type: 'textarea', label: { sl: 'Napaka Pošte', en: 'Pošta error' } },
  ],
})

export const trackingNumberField = (name = 'trackingNumber'): Field => ({
  name,
  type: 'text',
  label: { sl: 'Številka za sledenje', en: 'Tracking number' },
})

export const trackingUrlField = (name = 'trackingUrl'): Field => ({
  name,
  type: 'text',
  label: { sl: 'Povezava za sledenje', en: 'Tracking link' },
})

export const trackingEmailSentAtField = (name = 'trackingEmailSentAt'): Field => ({
  name,
  type: 'date',
  label: { sl: 'Sledenje poslano kupcu', en: 'Tracking emailed' },
  admin: { readOnly: true, ...dt },
})

/** Every data field the plugin uses — for placing them yourself (e.g. inside a tab) with `addFields: false`. */
export const postaFields = (names: Partial<PostaFieldNames> = {}, opts: { sendTracking?: boolean } = {}): Field[] => [
  trackingNumberField(names.trackingNumber),
  trackingUrlField(names.trackingUrl),
  ...(opts.sendTracking ? [trackingEmailSentAtField(names.trackingEmailSentAt)] : []),
  postaGroupField(names.group),
]

/** The admin panel as a UI field — for placing it yourself with `panel: false`. */
export const postaPanelField = (name = 'postaPanel', options: PostaPanelOptions = {}): Field => ({
  name,
  type: 'ui',
  admin: {
    components: {
      Field:
        options.className || options.styles === false
          ? { path: PANEL_COMPONENT, clientProps: { className: options.className, styles: options.styles !== false } }
          : PANEL_COMPONENT,
    },
  },
})

/**
 * Is a field called `name` already at the document's top level? Looks through
 * the containers that do not nest data: rows, collapsibles and unnamed tabs.
 */
export function hasField(fields: Field[], name: string): boolean {
  for (const f of fields as any[]) {
    if (f.name === name && f.type !== 'tabs') return true
    if ((f.type === 'row' || f.type === 'collapsible') && hasField(f.fields ?? [], name)) return true
    if (f.type === 'tabs') {
      for (const tab of f.tabs ?? []) {
        if (tab.name) {
          if (tab.name === name) return true
        } else if (hasField(tab.fields ?? [], name)) return true
      }
    }
  }
  return false
}
