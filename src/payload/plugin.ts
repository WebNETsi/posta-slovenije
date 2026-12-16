import type { CollectionConfig, Config, Field, Plugin } from 'payload'
import { createEndpoints } from './endpoints'
import {
  hasField,
  postaGroupField,
  postaPanelField,
  trackingEmailSentAtField,
  trackingNumberField,
  trackingUrlField,
} from './fields'
import { resolveOptions, type PostaPluginOptions } from './types'

/**
 * Adds Pošta Slovenije shipping to an orders collection: the fields that store
 * a submission, the endpoints that talk to Pošta, and a panel on the order
 * screen to create the shipment, print the label, storno it and (optionally)
 * e-mail the tracking number.
 */
export const postaPlugin =
  (options: PostaPluginOptions): Plugin =>
  (incoming: Config): Config => {
    if (options.disabled) return incoming
    if (typeof options?.mapOrder !== 'function') throw new Error('@webnet/posta-slovenije: postaPlugin needs a mapOrder function.')
    if (options.email && !options.email.brand && !options.email.render) {
      throw new Error('@webnet/posta-slovenije: the "email" option needs a "brand" (for the built-in template) or a "render" function.')
    }
    const o = resolveOptions(options)
    const collections = incoming.collections ?? []
    if (!collections.some((c) => c.slug === o.collection)) {
      throw new Error(`@webnet/posta-slovenije: collection "${o.collection}" not found. Set the "collection" option to your orders collection.`)
    }

    return {
      ...incoming,
      collections: collections.map((c): CollectionConfig => {
        if (c.slug !== o.collection) return c
        const fields: Field[] = [...c.fields]
        if (o.addFields) {
          const F = o.fields
          if (!hasField(fields, F.trackingNumber)) fields.push(trackingNumberField(F.trackingNumber))
          if (!hasField(fields, F.trackingUrl)) fields.push(trackingUrlField(F.trackingUrl))
          if ((o.sendTracking || o.email) && !hasField(fields, F.trackingEmailSentAt)) fields.push(trackingEmailSentAtField(F.trackingEmailSentAt))
          if (!hasField(fields, F.group)) fields.push(postaGroupField(F.group))
        }
        if (o.panel && !hasField(fields, 'postaPanel')) fields.unshift(postaPanelField('postaPanel', o.panelOptions))
        return {
          ...c,
          fields,
          endpoints: c.endpoints === false ? false : [...(c.endpoints ?? []), ...createEndpoints(o)],
        }
      }),
    }
  }
