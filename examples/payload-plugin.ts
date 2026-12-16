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

  // Optional: the plugin sends the tracking e-mail (sl / en / de / hr / sr / mk) in your branding,
  // and the panel gets a "send tracking number" button and an e-mail preview.
  email: {
    brand: {
      name: 'Moja trgovina',
      logoUrl: 'https://moja-trgovina.si/logo-email.png',
      url: 'https://moja-trgovina.si',
      supportEmail: 'info@moja-trgovina.si',
      colors: { primary: '#e30613', onPrimary: '#ffffff', header: '#111111' },
      fontFamily: 'Inter, Arial, sans-serif',
      footer: ['Moja trgovina d.o.o.', 'Testna ulica 1, 1000 Ljubljana'],
    },
    replyTo: 'info@moja-trgovina.si',
    locale: ({ order }) => order.locale ?? 'sl',
    orderNumber: ({ order }) => order.orderNumber ?? order.id,
    texts: { sl: { button: 'Kje je moj paket?' } },
    // Extra order fields to save together with trackingEmailSentAt:
    afterSend: ({ order }) => (order.status === 'paid' ? { status: 'shipped' } : undefined),
    // Or replace the template entirely:
    // render: async (ctx) => ({ subject: '…', html: await myTemplate(ctx) }),
  },

  // Style the panel from your admin CSS: .my-posta.wps { --wps-accent: #e30613 }
  panel: { className: 'my-posta' },

  hooks: {
    // Throw to stop a submission with a message for the staff.
    beforeCreate: ({ order }) => {
      if (order.status === 'cancelled') throw new Error('Naročilo je preklicano.')
    },
  },
})
