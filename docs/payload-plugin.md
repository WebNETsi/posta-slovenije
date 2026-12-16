# Payload plugin

```ts
import { postaPlugin } from '@webnet/posta-slovenije/payload'
```

For Payload 3 projects with a collection of orders. The plugin adds to that collection:

1. **Fields** that store a submission — `trackingNumber`, `trackingUrl` and a read-only `posta` group.
2. **Endpoints** that talk to Pošta.
3. A **panel** at the top of the order screen: create the shipment, print the label, storno, and optionally e-mail the tracking number.
4. Optionally, a **tracking e-mail** in six languages that you brand with your logo and colours — or replace with your own template.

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
| `trackingNote` | | A note under the "send tracking number" button, e.g. what happens to the order status. |
| `trackingSentMessage` | "E-pošta poslana." | Shown after the tracking e-mail went out. |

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
| `panel` | `true` | Add the panel as the first field. `false` to place it yourself; `{ className, styles }` to theme it — see [The panel](#the-panel). |
| `email` | | Send the tracking e-mail: brandable built-in template or your own. See [Tracking e-mail](#tracking-e-mail). |
| `sendTracking` | | Send the tracking number entirely your own way; takes precedence over `email`. |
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
| `trackingEmailSentAt` | date | Only with `email` or `sendTracking`. Read-only. |
| `posta` | group, read-only | `status` (`processing` \| `ok` \| `error` \| `cancelled`), `guid`, `parcelType`, `weightGrams`, `codAmount`, `declaredValue`, `services`, `processNumber`, `submittedAt`, `labelPrintedAt`, `cancelledAt`, `cancelledNumber`, `test`, `error` |

`posta.status` is text on purpose: a select would be a Postgres enum and a migration each time it changes.

To place them yourself — inside a "Pošiljka" tab, say — turn `addFields` off or simply put them where you want; the plugin skips what is already there:

```ts
import { postaFields, postaPanelField } from '@webnet/posta-slovenije/payload'

fields: [
  postaPanelField(),                       // the panel, wherever you like
  { type: 'tabs', tabs: [
    { label: 'Pošiljka', fields: postaFields({}, { sendTracking: true }) },   // true when you use `email` or `sendTracking`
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
| POST | `/:id/posta/send-tracking` | Only with `email` or `sendTracking`. |
| GET | `/:id/posta/email-preview?locale=xx` | Only with `email`. The tracking e-mail as an HTML page; nothing is sent. |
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

Give the plugin an `email` option and it sends the "your parcel is on its way" e-mail itself, through Payload's e-mail adapter. The panel gets a **Pošlji številko za sledenje kupcu** button and a **Predogled e-pošte** link.

### Brand it

```ts
email: {
  brand: {
    name: 'Moja trgovina',
    logoUrl: 'https://moja-trgovina.si/logo-email.png',   // absolute URL; PNG or JPG
    logoWidth: 180,
    url: 'https://moja-trgovina.si',
    supportEmail: 'info@moja-trgovina.si',
    colors: {
      primary: '#e30613',      // button, badge, tracking number
      onPrimary: '#ffffff',    // text on the button
      text: '#1f2937',
      muted: '#6b7280',
      background: '#f3f4f6',   // around the card
      card: '#ffffff',
      border: '#e5e7eb',
      header: '#111111',       // strip behind the logo
      onHeader: '#ffffff',     // shop name there, when there is no logo
    },
    fontFamily: "Inter, Arial, sans-serif",
    radius: 8,
    footer: ['Moja trgovina d.o.o.', 'Testna ulica 1, 1000 Ljubljana'],
  },
  from: 'Moja trgovina <info@moja-trgovina.si>',   // optional; default is the adapter's
  replyTo: 'info@moja-trgovina.si',
},
```

Only `name` is required. Everything else has a neutral default. A sample of the result is in [tracking-email-preview.html](tracking-email-preview.html).

`brand` can be a function when the look depends on the order — one logo per language or domain:

```ts
brand: ({ order, locale }) => (locale === 'de' ? germanBrand : slovenianBrand),
```

### Language and wording

The template is built in for **sl, en, de, hr, sr and mk**. The language is the order's `locale` field by default (falling back to English for anything else); point it elsewhere with `locale`:

```ts
email: {
  brand,
  locale: ({ order }) => order.language ?? 'sl',
  orderNumber: ({ order }) => order.orderNumber,     // shown as "Naročilo #…"; default is the id
  to: ({ order }) => order.customerEmail,            // default is order.email
  texts: {
    sl: { heading: 'Paket {brand} je na poti', button: 'Kje je moj paket?' },
    it: { /* a new language needs every text — start from TRACKING_EMAIL_TEXTS.en */ },
  },
},
```

Every text can be overridden per language: `subject`, `preheader`, `badge`, `heading`, `hello`, `intro`, `orderLabel`, `trackingLabel`, `carrierLabel`, `carrier`, `button`, `plainLink`, `cod`, `questions`. Placeholders: `{order}`, `{tracking}`, `{amount}`, `{email}`, `{brand}`.

The cash-on-delivery line appears when the shipment was created with COD; the "Questions?" line when the brand has a `supportEmail`.

### Your own template

When the built-in layout is not enough, return your own HTML. The plugin still picks the recipient, sends, serves the preview and records `trackingEmailSentAt`:

```ts
email: {
  render: async ({ order, req, locale, trackingNumber, trackingUrl, codAmount, orderNumber, brand, preview }) => ({
    subject: `Naročilo #${orderNumber} je na poti`,
    html: await renderMyShopEmail({ order, trackingNumber, trackingUrl, locale }),
    text: `Številka za sledenje: ${trackingNumber}`,   // optional
  }),
},
```

`preview` is true when the HTML is for the preview link; before a shipment exists the preview uses the sample number `CE123456789SI`.

To start from the built-in template and wrap or tweak it, call `buildTrackingEmail` from the core inside `render`.

### After sending

```ts
email: {
  brand,
  afterSend: ({ order }) => (order.status === 'paid' ? { status: 'shipped' } : undefined),
},
```

An object you return is saved on the order together with `trackingEmailSentAt`.

### Preview

`GET /api/<collection>/:id/posta/email-preview` returns the e-mail as an HTML page for that order — add `?locale=de` to see another language. Nothing is sent. It is the quickest way to tune a brand: change the options, reload the page.

### Sending it some other way

`sendTracking` bypasses all of the above — the plugin calls your function and you do the rest (another mailer, SMS). It takes precedence over `email`, and there is no preview.

```ts
sendTracking: async ({ order, req, trackingNumber, trackingUrl }) => {
  await mySmsGateway.send(order.phone, `Paket je na poti: ${trackingUrl}`)
  return { status: 'shipped' }   // optional: extra order fields to save
},
```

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
- It brings its own small stylesheet built on Payload's theme variables, so it follows light and dark mode.
- After each action the page reloads. That is deliberate: the document form would otherwise save its stale copy of `trackingNumber` over the fresh one.
- "Natisni nalepko" prints through a hidden iframe so no extra tab opens; if the browser blocks that, the PDF opens in a new tab.
- It renders nothing on the "create new order" screen (no id yet).

### Styling the panel

Give the panel a class and style it from your admin CSS (`custom.css` / `custom.scss`):

```ts
postaPlugin({ panel: { className: 'my-posta' }, /* … */ })
// or, when you place it yourself:
postaPanelField('postaPanel', { className: 'my-posta' })
```

For colours, corners and the font, set variables:

```css
.my-posta.wps {
  --wps-accent: #e30613;      /* primary buttons */
  --wps-on-accent: #fff;
  --wps-bg: #fff;             /* card background */
  --wps-border: #e5e7eb;
  --wps-radius: 3px;
  --wps-text: inherit;
  --wps-muted: #6b7280;
  --wps-danger: #a3122a;
  --wps-field-bg: #fff;
  --wps-field-border: #d1d5db;
  --wps-font: inherit;
}
```

For anything else, write rules for the `wps-*` classes, prefixed with your class so they outrank the built-in ones:

```css
.my-posta.wps .wps-tn strong { font-family: ui-monospace, monospace; }
.my-posta.wps .wps-services  { flex-direction: row; flex-wrap: wrap; }
```

Classes: `wps` (root), `wps-head`, `wps-head-links`, `wps-link`, `wps-badge`, `wps-msg` (+ `-ok` / `-err` / `-info`), `wps-mut`, `wps-warn`, `wps-form`, `wps-parcel`, `wps-tn`, `wps-actions`, `wps-btn` (+ `wps-primary` / `wps-danger`), `wps-mail`, `wps-row`, `wps-narrow`, `wps-check`, `wps-services`, `wps-addr`.

`panel: { styles: false }` drops the built-in stylesheet completely, if you would rather start from nothing.

## Using the endpoints without the panel

Set `panel: false` and call the endpoints from your own UI; the response shapes are the ones in the table above. To wire the endpoints into a collection by hand instead of through the plugin, use `postaEndpoints(options)` — it takes the same options and returns the `Endpoint[]`.
