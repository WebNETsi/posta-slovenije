/**
 * Example: Pošta Slovenije on an `orders` collection in a Payload 3 project.
 * Add the result to `plugins` in payload.config.ts.
 */
import { postaPlugin } from '@webnet/posta-slovenije/payload'

export const posta = postaPlugin({
  collection: 'orders',

  // Who may create shipments. Without this, the collection's own `update` access decides.
  access: ({ req }) => (req.user as { role?: string } | null)?.role === 'admin',

  // Your order → what the shipment form starts with. Staff can change everything before sending.
  mapOrder: ({ order }) => {
    const grams = (order.items ?? []).reduce(
      (sum: number, i: { weightGrams?: number; quantity?: number }) => sum + (i.weightGrams ?? 0) * (i.quantity ?? 1),
      0,
    )
    const payOnDelivery = order.paymentMethod === 'cod'
    return {
      addressee: {
        name: order.shippingAddress?.name,
        name2: order.shippingAddress?.company,
        street: order.shippingAddress?.street,
        postalCode: order.shippingAddress?.postalCode,
        post: order.shippingAddress?.city,
        country: order.shippingAddress?.country ?? 'SI',
        phone: order.shippingAddress?.phone,
        email: order.email,
      },
      weightGrams: Math.round(grams * 1.05 + 150), // + packaging
      codAmount: payOnDelivery ? Number(order.total) : 0,
      declaredValue: Number(order.subtotal) || 0,
      payOnDelivery,
      reference: `Narocilo ${order.orderNumber ?? order.id}`,
    }
  },

  // Optional: adds the "send tracking number" button to the panel.
  sendTracking: async ({ order, req, trackingNumber, trackingUrl }) => {
    await req.payload.sendEmail({
      to: order.email,
      subject: `Vaša pošiljka je na poti (${trackingNumber})`,
      html: `<p>Paket smo predali Pošti Slovenije.</p><p><a href="${trackingUrl}">Sledi pošiljki ${trackingNumber}</a></p>`,
    })
    // Extra order fields to save together with trackingEmailSentAt:
    return order.status === 'paid' ? { status: 'shipped' } : undefined
  },

  hooks: {
    // Throw to stop a submission with a message for the staff.
    beforeCreate: ({ order }) => {
      if (order.status === 'cancelled') throw new Error('Naročilo je preklicano.')
    },
  },
})
