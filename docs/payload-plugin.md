# Payload plugin

```ts
import { postaPlugin } from '@webnet/posta-slovenije/payload'
```

For Payload 3 projects with a collection of orders. The plugin adds to that collection:

1. **Fields** that store a submission — `trackingNumber`, `trackingUrl` and a read-only `posta` group.
2. **Endpoints** that talk to Pošta.
3. A **panel** at the top of the order screen: create the shipment, print the label, storno, and optionally e-mail the tracking number.

## Setup

1. Install the package and set the `POSTA_*` variables ([configuration.md](configuration.md)).
2. Add the plugin:

   ```ts
   plugins: [
     postaPlugin({
       collection: 'orders',
       mapOrder: ({ order }) => ({ /* see below */ }),
     }),
   ]
   ```

3. Regenerate the import map so the admin can load the panel, and the types:

   ```bash
   pnpm payload generate:importmap
   pnpm payload generate:types
   ```

4. Update the database schema — the plugin adds columns. Create and run a migration, or use push in development.
5. Open an order. The panel is at the top.

A complete example is in [examples/payload-plugin.ts](../examples/payload-plugin.ts).

## `mapOrder` — the one thing you must write

Order collections differ from project to project, so the plugin asks you to translate. `mapOrder` receives the order (depth 0) and returns what the shipment form starts with. Staff can change every value before sending.

```ts
mapOrder: ({ order, req }) => ({
  addressee: {
    name: order.shippingAddress?.name,
    name2: order.billing?.company,          // second line on the label
    street: order.shippingAddress?.street,
    postalCode: order.shippingAddress?.postalCode,
    post: order.shippingAddress?.city,
    country: order.shippingAddress?.country ?? 'SI',
    phone: order.shippingAddress?.phone,
    email: order.email,
  },
  weightGrams: 2400,                         // packaging included
  codAmount: order.paymentMethod === 'cod' ? Number(order.total) : 0,
  declaredValue: Number(order.subtotal),     // offered when staff tick "Označena vrednost"
  payOnDelivery: order.paymentMethod === 'cod',
  reference: `Narocilo ${order.id}`,
})
```

| Field | Default | Notes |
|---|---|---|
| `addressee` | | Missing parts are left empty for staff to fill in. The address box opens by itself when the phone or post is missing. |
| `weightGrams` | `0` | The form will not submit without a weight. |
| `parcelType` | smallest MojPaket for the weight | Or the international type when `country` is not `SI`. |
| `codAmount` | `0` | When above 0, "Odkupnina" starts ticked with this amount. |
| `declaredValue` | `0` | Starts unticked. |
| `services` | `[]` | Codes ticked by default, e.g. `['D+1']`. |
| `notifyEmail` | `true` | Whether Pošta gets the customer's e-mail for its own notifications. |
| `payOnDelivery` | `false` | Shows a reminder when the order is COD but the COD box is unticked. |
| `weightNote` | | A line under the weight field, e.g. "nekateri izdelki nimajo mase — stehtajte". |
| `reference` | `Narocilo <id>` | Shown on Pošta tracking and on the COD payment. |
| `invoice` | the order id | For parcels abroad. |

`mapOrder` may be async and can use `req.payload` to look things up (product weights, the customer's phone).

## Options

| Option | Default | |
|---|---|---|
| `collection` | `'orders'` | Slug of the orders collection. The plugin throws at startup if it does not exist. |
| `mapOrder` | required | See above. |
| `config` | `configFromEnv()` | A `PostaConfig`, `null`, or a (possibly async) function returning one. Resolved on every request. |
| `access` | the collection's `update` access | `({ req, id }) => boolean`. See [Access](#access). |
| `fields` | `{ group: 'posta', trackingNumber: 'trackingNumber', trackingUrl: 'trackingUrl', trackingEmailSentAt: 'trackingEmailSentAt' }` | Rename the fields the plugin uses. |
| `addFields` | `true` | Add the fields that the collection does not already have. |
| `panel` | `true` | Add the panel as the first field. |
| `sendTracking` | | Enables the "send tracking number" button. See [Tracking e-mail](#tracking-e-mail). |
| `hooks` | | `beforeCreate`, `afterCreate`, `afterCancel`. See [Hooks](#hooks). |
| `updateContext` | `{ postaUpdate: true }` | `context` on every order update the plugin makes. |
| `locale` | `'auto'` | `'auto'` follows the admin language (Slovenian, otherwise English); `'sl'` / `'en'` force one. |
| `disabled` | `false` | Leave the collection untouched. |

## Fields

Added at the end of the collection unless a field with the same name already exists at the top level (rows, collapsibles and unnamed tabs are looked into):

| Field | Type | |
|---|---|---|
| `trackingNumber` | text | Staff can still type a number by hand for other carriers. |
| `trackingUrl` | text | |
| `trackingEmailSentAt` | date | Only with `sendTracking`. Read-only. |
| `posta` | group, read-only | `status` (`processing` \| `ok` \| `error` \| `cancelled`), `guid`, `parcelType`, `weightGrams`, `codAmount`, `declaredValue`, `services`, `processNumber`, `submittedAt`, `labelPrintedAt`, `cancelledAt`, `cancelledNumber`, `test`, `error` |

`posta.status` is text on purpose: a select would be a Postgres enum and a migration each time it changes.

To place them yourself — inside a "Pošiljka" tab, say — turn `addFields` off or simply put them where you want; the plugin skips what is already there:

```ts
import { postaFields, postaPanelField } from '@webnet/posta-slovenije/payload'

fields: [
  postaPanelField(),                       // the panel, wherever you like
  { type: 'tabs', tabs: [
    { label: 'Pošiljka', fields: postaFields({}, { sendTracking: true }) },
  ] },
]
```

The plugin's fields must stay at the document's top level: do not put them inside a named group or a named tab.

## Endpoints

Under `/api/<collection>`:

| Method | Path | |
|---|---|---|
| GET | `/:id/posta` | State of the shipment plus form defaults (parcel types, services, values from `mapOrder`). |
| POST | `/:id/posta` | Create the shipment. Body: `{ parcelType, weightGrams, codAmount, declaredValue, services, notifyEmail, addressee }`. |
| POST | `/:id/posta/refresh` | Ask Pošta again when the create answered 202. |
| GET | `/:id/posta/label?format=a5\|a6\|a4` | The label PDF. Sets `posta.labelPrintedAt` the first time. |
| POST | `/:id/posta/cancel` | Storno. Clears `trackingNumber` / `trackingUrl`, sets `posta.status` to `cancelled`. |
| POST | `/:id/posta/send-tracking` | Only with `sendTracking`. |
| GET | `/posta/popis?date=YYYY-MM-DD` | The day's handover list as a PDF (default today). |

Status codes: 200 done · 202 Pošta is still processing (`{ pending: true }`) · 400 invalid data (`{ error, problems }`) · 403 no access · 404 no order / no shipment · 409 a shipment already exists or is being processed · 422 Pošta refused the data · 500 not configured · 502 Pošta could not be reached. Errors are `{ error: string }`, written for staff.

What create does, in order: checks the order has no live shipment → builds the input from the form → validates locally → `beforeCreate` → `R_GetGuid` + `C_PostData` → **saves the guid with `status: 'processing'`** → waits up to 25 s for the tracking number → saves it with `status: 'ok'`. If the wait runs out, the guid is already stored and "Preveri status" (`/refresh`) finishes the job.

## Access

By default an endpoint is allowed when the collection's own `update` access allows the logged-in user to update that order — so whoever may edit orders may ship them, and customers who can only read their orders cannot. A query-constraint result is checked against the order; for the popis (which has no order) only a plain `true` counts.

Override it when shipping should be narrower or wider:

```ts
access: ({ req }) => req.user?.role === 'admin' || req.user?.role === 'warehouse',
```

The endpoints then read and write the order with `overrideAccess: true`, so `access` is the only gate. Anonymous requests are always refused unless your `access` function says otherwise.

## Tracking e-mail

The plugin does not ship an e-mail template; each shop has its own. Give it a function and the panel grows a "Pošlji številko za sledenje kupcu" button:

```ts
sendTracking: async ({ order, req, trackingNumber, trackingUrl }) => {
  await req.payload.sendEmail({ to: order.email, subject: '…', html: '…' })
  return { status: 'shipped' }   // optional: extra order fields to save
},
```

After it resolves, the plugin stores `trackingEmailSentAt` (and anything you returned). Throw to report a failure to the staff.

## Hooks

```ts
hooks: {
  beforeCreate: ({ order, input, req, config }) => { /* throw new Error('…') to stop */ },
  afterCreate:  ({ order, input, result, req, config }) => ({ /* extra order fields */ }),
  afterCancel:  ({ order, trackingNumber, req, config }) => ({ /* extra order fields */ }),
}
```

- `beforeCreate` runs after validation and before anything is sent. A thrown error's message is shown to the staff (HTTP 400).
- `afterCreate` runs once Pošta returned the tracking number, also when that happens through `/refresh` (then `input` is undefined). An object you return is merged into the same order update.
- `afterCancel` runs after a storno; same return rule.

Every update the plugin makes carries `context: { postaUpdate: true }`, so your own collection hooks can tell them apart:

```ts
beforeChange: [({ context, data }) => { if (context.postaUpdate) return data /* skip my logic */ }]
```

## The panel

`PostaPanel` (`@webnet/posta-slovenije/payload/client`) is a client component that talks to the endpoints above. It has four states: not configured, the form, "Pošta is still processing", and the created shipment (tracking number, print / PDF buttons, tracking e-mail, storno).

- Text is Slovenian when the admin language is Slovenian, English otherwise.
- It brings its own small stylesheet built on Payload's theme variables, so it follows light and dark mode. Class names are prefixed `wps-` if you want to override something in your admin CSS.
- After each action the page reloads. That is deliberate: the document form would otherwise save its stale copy of `trackingNumber` over the fresh one.
- "Natisni nalepko" prints through a hidden iframe so no extra tab opens; if the browser blocks that, the PDF opens in a new tab.
- It renders nothing on the "create new order" screen (no id yet).

## Using the endpoints without the panel

Set `panel: false` and call the endpoints from your own UI; the response shapes are the ones in the table above. To wire the endpoints into a collection by hand instead of through the plugin, use `postaEndpoints(options)` — it takes the same options and returns the `Endpoint[]`.
