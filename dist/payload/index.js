import {
  OPTIONAL_SERVICES,
  PARCEL_TYPES,
  PostaError,
  buildRecord,
  buildTrackingEmail,
  configFromEnv,
  deleteParcel,
  getGuid,
  getPopis,
  interpretStatus,
  labelFormat,
  labelPdf,
  postData,
  suggestParcelType,
  trackingUrl,
  validateShipment,
  waitForStatus
} from "../chunk-DV43RNI3.js";

// src/payload/messages.ts
var M = {
  forbidden: { sl: "Dostop samo za osebje.", en: "Staff only." },
  notConfigured: {
    sl: "Po\u0161ta ni nastavljena: manjkajo POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID, POSTA_POGODBA_ID.",
    en: "Po\u0161ta is not configured: POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID, POSTA_POGODBA_ID are missing."
  },
  noOrder: { sl: "Naro\u010Dilo ne obstaja.", en: "The order does not exist." },
  exists: {
    sl: "Po\u0161iljka \u017Ee obstaja ({n}). Za novo jo najprej stornirajte.",
    en: "A shipment already exists ({n}). Cancel it first to create a new one."
  },
  stillProcessing: {
    sl: "Prej\u0161nja oddaja se \u0161e obdeluje \u2014 kliknite \xBBPreveri status\xAB.",
    en: "The previous submission is still being processed \u2014 click \u201CCheck status\u201D."
  },
  noSubmission: { sl: "Za to naro\u010Dilo \u0161e ni oddaje na Po\u0161to.", en: "Nothing has been submitted to Po\u0161ta for this order yet." },
  noParcel: { sl: "Naro\u010Dilo \u0161e nima Po\u0161tne po\u0161iljke.", en: "The order has no Po\u0161ta shipment yet." },
  refused: { sl: "Po\u0161ta je zavrnila po\u0161iljko.", en: "Po\u0161ta refused the shipment." },
  connection: { sl: "Povezava s Po\u0161to ni uspela: {n}", en: "Could not reach Po\u0161ta: {n}" },
  badDate: { sl: "Datum mora biti v obliki LLLL-MM-DD.", en: "The date must be YYYY-MM-DD." },
  noneThatDay: { sl: "Za {n} ni oddanih po\u0161iljk.", en: "No shipments were submitted on {n}." },
  noTracking: { sl: "Naro\u010Dilo \u0161e nima \u0161tevilke za sledenje.", en: "The order has no tracking number yet." },
  noSendTracking: { sl: "Po\u0161iljanje \u0161tevilke za sledenje ni nastavljeno.", en: "Sending the tracking number is not set up." },
  noRecipient: { sl: "Naro\u010Dilo nima e-po\u0161te kupca.", en: "The order has no customer e-mail." },
  mailFailed: { sl: "E-po\u0161te ni bilo mogo\u010De poslati: {n}", en: "The e-mail could not be sent: {n}" }
};
var msg = (locale, key, n = "") => M[key][locale].replace("{n}", String(n));
function localeOf(req, forced) {
  if (forced === "sl" || forced === "en") return forced;
  const lang = String(req?.i18n?.language ?? "sl").toLowerCase();
  return lang.startsWith("sl") ? "sl" : "en";
}

// src/payload/endpoints.ts
var json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
var fail = (message, status = 400) => json({ error: message }, status);
var pdf = (buf, name) => new Response(new Uint8Array(buf), {
  headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "no-store" }
});
async function readBody(req) {
  try {
    return await req.json?.() ?? {};
  } catch {
    return {};
  }
}
var idOf = (req) => req.routeParams?.id;
async function resolveConfig(o) {
  if (typeof o.config === "function") return await o.config() ?? null;
  if (o.config !== void 0) return o.config;
  return configFromEnv();
}
async function allowed(o, req, id) {
  if (o.access) return Boolean(await o.access({ req, id }));
  if (!req.user) return false;
  const update = req.payload.collections?.[o.collection]?.config?.access?.update;
  if (typeof update !== "function") return true;
  const result = await update({ req, id });
  if (result === true) return true;
  if (!result || typeof result !== "object") return false;
  if (id == null) return false;
  const found = await req.payload.find({
    collection: o.collection,
    where: { and: [{ id: { equals: id } }, result] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req
  });
  return found.docs.length > 0;
}
function createEndpoints(o) {
  const F = o.fields;
  const loadOrder = async (req) => {
    const id = idOf(req);
    if (!id) return null;
    try {
      return await req.payload.findByID({ collection: o.collection, id, depth: 0, overrideAccess: true, req });
    } catch {
      return null;
    }
  };
  const save = async (req, id, data) => await req.payload.update({
    collection: o.collection,
    id,
    data,
    depth: 0,
    overrideAccess: true,
    context: o.updateContext,
    req
  });
  const postaMessage = (l, err) => err instanceof PostaError ? err.message : msg(l, "connection", err?.message ?? String(err));
  const begin = async (req, needConfig = true) => {
    const l = localeOf(req, o.locale);
    if (!await allowed(o, req, idOf(req))) return { stop: fail(msg(l, "forbidden"), 403) };
    const cfg = await resolveConfig(o);
    if (needConfig && !cfg) return { stop: fail(msg(l, "notConfigured"), 500) };
    return { l, cfg };
  };
  const patchFor = (order, r) => {
    const posta = { ...order[F.group] ?? {}, processNumber: r.processNumber ?? order[F.group]?.processNumber ?? null };
    if (r.state === "ok") {
      return {
        [F.trackingNumber]: r.trackingNumber,
        [F.trackingUrl]: r.trackingUrl,
        [F.group]: { ...posta, status: "ok", error: "" }
      };
    }
    if (r.state === "processing") return { [F.group]: { ...posta, status: "processing" } };
    return { [F.group]: { ...posta, status: "error", error: r.error ?? "" } };
  };
  const settle = async (req, l, cfg, order, r, input) => {
    let data = patchFor(order, r);
    if (r.state === "ok") {
      const extra = await o.hooks?.afterCreate?.({ order, req, config: cfg, input, result: r });
      if (extra && typeof extra === "object") data = { ...data, ...extra };
    }
    const updated = await save(req, order.id, data);
    if (r.state === "ok") return json({ ok: true, trackingNumber: updated[F.trackingNumber] });
    if (r.state === "processing") return json({ pending: true }, 202);
    return fail(updated[F.group]?.error || msg(l, "refused"), 422);
  };
  const endpoints = [
    {
      path: "/:id/posta",
      method: "get",
      handler: async (req) => {
        const b = await begin(req, false);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        const state = {
          id: order.id,
          trackingNumber: order[F.trackingNumber] ?? "",
          trackingUrl: order[F.trackingUrl] ?? "",
          trackingEmailSentAt: order[F.trackingEmailSentAt] ?? null,
          posta: order[F.group] ?? null
        };
        const canSendTracking = Boolean(o.sendTracking || o.email);
        const canPreviewEmail = Boolean(o.email && !o.sendTracking);
        if (!cfg) return json({ configured: false, test: true, state, canSendTracking, canPreviewEmail });
        const m = await o.mapOrder({ order, req });
        const a = m.addressee ?? {};
        const country = String(a.country || "SI").toUpperCase();
        const weightGrams = Math.max(0, Math.round(Number(m.weightGrams) || 0));
        return json({
          configured: true,
          test: cfg.test,
          state,
          canSendTracking,
          canPreviewEmail,
          trackingNote: m.trackingNote ?? "",
          trackingSentMessage: m.trackingSentMessage ?? "",
          labelFormat: cfg.labelFormat,
          types: [
            ...Object.entries(PARCEL_TYPES).map(([id, t]) => ({ id: Number(id), label: t.label, maxGrams: t.maxGrams, domestic: true })),
            { id: cfg.intlParcelType, label: l === "en" ? "Parcel \u2013 international" : "Paket \u2013 mednarodni", maxGrams: 3e4, domestic: false }
          ],
          services: OPTIONAL_SERVICES.map((s) => ({ code: s.code, label: s[l], types: s.types })),
          weightNote: m.weightNote ?? "",
          payOnDelivery: Boolean(m.payOnDelivery),
          defaults: {
            parcelType: m.parcelType ?? suggestParcelType(weightGrams, country, cfg.intlParcelType),
            weightGrams,
            codAmount: Number(m.codAmount) || 0,
            declaredValue: Number(m.declaredValue) || 0,
            services: m.services ?? [],
            notifyEmail: m.notifyEmail !== false,
            addressee: {
              name: a.name ?? "",
              name2: a.name2 ?? "",
              street: a.street ?? "",
              postalCode: a.postalCode ?? "",
              post: a.post ?? "",
              country,
              phone: a.phone ?? "",
              email: a.email ?? ""
            }
          }
        });
      }
    },
    {
      path: "/:id/posta",
      method: "post",
      handler: async (req) => {
        const b = await begin(req);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        const current = order[F.group] ?? {};
        if (order[F.trackingNumber] && current.status === "ok") return fail(msg(l, "exists", order[F.trackingNumber]), 409);
        if (current.status === "processing") return fail(msg(l, "stillProcessing"), 409);
        const body = await readBody(req);
        const a = body.addressee ?? {};
        const m = await o.mapOrder({ order, req });
        const input = {
          parcelType: Number(body.parcelType),
          weightGrams: Number(body.weightGrams),
          codAmount: Number(body.codAmount) || 0,
          declaredValue: Number(body.declaredValue) || 0,
          services: (Array.isArray(body.services) ? body.services : []).map(String).filter((c) => OPTIONAL_SERVICES.some((s) => s.code === c)),
          addressee: {
            name: String(a.name ?? ""),
            name2: String(a.name2 ?? ""),
            street: String(a.street ?? ""),
            postalCode: String(a.postalCode ?? ""),
            post: String(a.post ?? ""),
            country: String(a.country ?? "SI").toUpperCase(),
            phone: String(a.phone ?? ""),
            email: body.notifyEmail === false ? "" : String(a.email ?? "")
          },
          reference: m.reference || `Narocilo ${order.id}`,
          invoice: m.invoice || String(order.id)
        };
        const problems = validateShipment(input, l);
        if (problems.length) return json({ error: problems.join(" "), problems }, 400);
        try {
          await o.hooks?.beforeCreate?.({ order, req, config: cfg, input });
        } catch (err) {
          return fail(err?.message ?? String(err), 400);
        }
        let guid;
        try {
          guid = await getGuid(cfg);
          await postData(cfg, guid, [buildRecord(input, { codCode: cfg.codCode, codIban: cfg.codIban })]);
        } catch (err) {
          await save(req, order.id, { [F.group]: { ...current, status: "error", error: postaMessage(l, err) } });
          return fail(postaMessage(l, err), 502);
        }
        const submitted = await save(req, order.id, {
          [F.group]: {
            guid,
            parcelType: input.parcelType,
            weightGrams: input.weightGrams,
            codAmount: input.codAmount || 0,
            declaredValue: input.declaredValue || 0,
            services: input.services.join(","),
            submittedAt: (/* @__PURE__ */ new Date()).toISOString(),
            test: cfg.test,
            status: "processing",
            error: "",
            processNumber: null,
            labelPrintedAt: null,
            cancelledAt: null,
            cancelledNumber: ""
          }
        });
        try {
          const st = await waitForStatus(cfg, guid, 25e3);
          return await settle(req, l, cfg, submitted, interpretStatus(guid, st, l), input);
        } catch (err) {
          return json({ pending: true, warning: postaMessage(l, err) }, 202);
        }
      }
    },
    {
      path: "/:id/posta/refresh",
      method: "post",
      handler: async (req) => {
        const b = await begin(req);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        const guid = order[F.group]?.guid;
        if (!guid) return fail(msg(l, "noSubmission"));
        try {
          const st = await waitForStatus(cfg, guid, 1e4);
          return await settle(req, l, cfg, order, interpretStatus(guid, st, l));
        } catch (err) {
          return fail(postaMessage(l, err), 502);
        }
      }
    },
    {
      path: "/:id/posta/label",
      method: "get",
      handler: async (req) => {
        const b = await begin(req);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        const posta = order?.[F.group];
        const number = order?.[F.trackingNumber];
        if (!order || !number || !posta?.guid) return fail(msg(l, "noParcel"), 404);
        const q = new URL(req.url || "http://x").searchParams;
        const format = labelFormat(q.get("format"), cfg.labelFormat);
        try {
          const file = await labelPdf(cfg, posta.guid, [number], format);
          if (!posta.labelPrintedAt) {
            await save(req, order.id, { [F.group]: { ...posta, labelPrintedAt: (/* @__PURE__ */ new Date()).toISOString() } });
          }
          return pdf(file, `spremnica-${number}-${format}.pdf`);
        } catch (err) {
          return fail(postaMessage(l, err), 502);
        }
      }
    },
    {
      path: "/:id/posta/cancel",
      method: "post",
      handler: async (req) => {
        const b = await begin(req);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        const posta = order[F.group] ?? {};
        const number = order[F.trackingNumber];
        if (posta.guid && number && posta.status === "ok") {
          try {
            await deleteParcel(cfg, posta.guid, number);
          } catch (err) {
            return fail(postaMessage(l, err), 502);
          }
        }
        let data = {
          [F.trackingNumber]: "",
          [F.trackingUrl]: "",
          [F.group]: { ...posta, status: "cancelled", error: "", cancelledAt: (/* @__PURE__ */ new Date()).toISOString(), cancelledNumber: number || "" }
        };
        const extra = await o.hooks?.afterCancel?.({ order, req, config: cfg, trackingNumber: number || "" });
        if (extra && typeof extra === "object") data = { ...data, ...extra };
        await save(req, order.id, data);
        return json({ ok: true });
      }
    },
    {
      path: "/posta/popis",
      method: "get",
      handler: async (req) => {
        const b = await begin(req);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const date = new URL(req.url || "http://x").searchParams.get("date") || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(msg(l, "badDate"));
        const start = /* @__PURE__ */ new Date(`${date}T00:00:00`);
        const end = new Date(start.getTime() + 864e5);
        const day = await req.payload.find({
          collection: o.collection,
          where: {
            and: [
              { [`${F.group}.submittedAt`]: { greater_than_equal: start.toISOString() } },
              { [`${F.group}.submittedAt`]: { less_than: end.toISOString() } },
              { [`${F.group}.guid`]: { exists: true } }
            ]
          },
          sort: `-${F.group}.submittedAt`,
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req
        });
        const guid = day.docs[0]?.[F.group]?.guid;
        if (!guid) return fail(msg(l, "noneThatDay", date), 404);
        try {
          return pdf(await getPopis(cfg, guid, date), `popis-oddanih-posiljk-${date}.pdf`);
        } catch (err) {
          return fail(postaMessage(l, err), 502);
        }
      }
    }
  ];
  const emailContext = async (req, order, cfg, preview, localeOverride) => {
    const e = o.email;
    const number = String(order[F.trackingNumber] || "") || (preview ? "CE123456789SI" : "");
    const locale = String(localeOverride || e.locale?.({ order, req }) || order.locale || "sl");
    return {
      order,
      req,
      config: cfg,
      trackingNumber: number,
      trackingUrl: String(order[F.trackingUrl] || "") || trackingUrl(number),
      locale,
      brand: (typeof e.brand === "function" ? await e.brand({ order, req, locale }) : e.brand) ?? { name: "" },
      codAmount: Number(order[F.group]?.codAmount) || 0,
      orderNumber: e.orderNumber ? e.orderNumber({ order }) : order.id,
      preview
    };
  };
  const renderEmail = async (ctx) => o.email.render ? await o.email.render(ctx) : buildTrackingEmail({
    brand: ctx.brand,
    trackingNumber: ctx.trackingNumber,
    trackingUrl: ctx.trackingUrl,
    orderNumber: ctx.orderNumber,
    locale: ctx.locale,
    codAmount: ctx.codAmount,
    texts: o.email.texts
  });
  if (o.email && !o.sendTracking) {
    endpoints.push({
      path: "/:id/posta/send-tracking",
      method: "post",
      handler: async (req) => {
        const b = await begin(req, false);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        if (!order[F.trackingNumber]) return fail(msg(l, "noTracking"));
        const e = o.email;
        const to = String((e.to ? e.to({ order, req }) : order.email) || "").trim();
        if (!to) return fail(msg(l, "noRecipient"));
        let ctx;
        try {
          ctx = await emailContext(req, order, cfg, false);
          const mail = await renderEmail(ctx);
          await req.payload.sendEmail({
            to,
            subject: mail.subject,
            html: mail.html,
            ...mail.text ? { text: mail.text } : {},
            ...e.from ? { from: e.from } : {},
            ...e.replyTo ? { replyTo: e.replyTo } : {},
            ...e.bcc ? { bcc: e.bcc } : {}
          });
        } catch (err) {
          return fail(msg(l, "mailFailed", err?.message ?? String(err)), 502);
        }
        const extra = await e.afterSend?.(ctx);
        await save(req, order.id, { [F.trackingEmailSentAt]: (/* @__PURE__ */ new Date()).toISOString(), ...extra && typeof extra === "object" ? extra : {} });
        return json({ ok: true, sentTo: to });
      }
    });
    endpoints.push({
      path: "/:id/posta/email-preview",
      method: "get",
      handler: async (req) => {
        const b = await begin(req, false);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        try {
          const locale = new URL(req.url || "http://x").searchParams.get("locale");
          const mail = await renderEmail(await emailContext(req, order, cfg, true, locale));
          return new Response(mail.html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Email-Subject": encodeURIComponent(mail.subject) } });
        } catch (err) {
          return fail(err?.message ?? String(err), 500);
        }
      }
    });
  }
  if (o.sendTracking) {
    endpoints.push({
      path: "/:id/posta/send-tracking",
      method: "post",
      handler: async (req) => {
        const b = await begin(req, false);
        if (b.stop) return b.stop;
        const { l, cfg } = b;
        const order = await loadOrder(req);
        if (!order) return fail(msg(l, "noOrder"), 404);
        const number = order[F.trackingNumber];
        if (!number) return fail(msg(l, "noTracking"));
        let extra;
        try {
          extra = await o.sendTracking({ order, req, config: cfg, trackingNumber: number, trackingUrl: order[F.trackingUrl] ?? "" });
        } catch (err) {
          return fail(msg(l, "mailFailed", err?.message ?? String(err)), 502);
        }
        await save(req, order.id, { [F.trackingEmailSentAt]: (/* @__PURE__ */ new Date()).toISOString(), ...extra && typeof extra === "object" ? extra : {} });
        return json({ ok: true });
      }
    });
  }
  return endpoints;
}

// src/payload/fields.ts
var PANEL_COMPONENT = "@webnet/posta-slovenije/payload/client#PostaPanel";
var dt = { date: { pickerAppearance: "dayAndTime" } };
var postaGroupField = (name = "posta") => ({
  name,
  type: "group",
  label: { sl: "Po\u0161ta Slovenije", en: "Po\u0161ta Slovenije" },
  admin: { readOnly: true },
  fields: [
    {
      type: "row",
      fields: [
        { name: "status", type: "text", label: { sl: "Stanje oddaje", en: "Submission state" }, admin: { width: "25%" } },
        { name: "parcelType", type: "number", label: { sl: "Vrsta po\u0161iljke", en: "Parcel type" }, admin: { width: "25%" } },
        { name: "weightGrams", type: "number", label: { sl: "Masa (g)", en: "Weight (g)" }, admin: { width: "25%" } },
        { name: "test", type: "checkbox", label: { sl: "Testni stre\u017Enik", en: "Test server" }, admin: { width: "25%" } }
      ]
    },
    {
      type: "row",
      fields: [
        { name: "codAmount", type: "number", label: { sl: "Odkupnina (\u20AC)", en: "COD (\u20AC)" }, admin: { width: "25%" } },
        { name: "declaredValue", type: "number", label: { sl: "Ozna\u010Dena vrednost (\u20AC)", en: "Declared value (\u20AC)" }, admin: { width: "25%" } },
        { name: "services", type: "text", label: { sl: "Storitve", en: "Services" }, admin: { width: "50%" } }
      ]
    },
    {
      type: "row",
      fields: [
        { name: "guid", type: "text", label: { sl: "\u017Deton oddaje (GUID)", en: "Submission GUID" }, admin: { width: "50%" } },
        { name: "processNumber", type: "number", label: { sl: "\u0160t. oddajnega popisa", en: "Process number" }, admin: { width: "50%" } }
      ]
    },
    {
      type: "row",
      fields: [
        { name: "submittedAt", type: "date", label: { sl: "Oddano", en: "Submitted" }, admin: { width: "33%", ...dt } },
        { name: "labelPrintedAt", type: "date", label: { sl: "Spremnica natisnjena", en: "Label printed" }, admin: { width: "33%", ...dt } },
        { name: "cancelledAt", type: "date", label: { sl: "Stornirano", en: "Cancelled" }, admin: { width: "34%", ...dt } }
      ]
    },
    { name: "cancelledNumber", type: "text", label: { sl: "Stornirana \u0161tevilka", en: "Cancelled number" } },
    { name: "error", type: "textarea", label: { sl: "Napaka Po\u0161te", en: "Po\u0161ta error" } }
  ]
});
var trackingNumberField = (name = "trackingNumber") => ({
  name,
  type: "text",
  label: { sl: "\u0160tevilka za sledenje", en: "Tracking number" }
});
var trackingUrlField = (name = "trackingUrl") => ({
  name,
  type: "text",
  label: { sl: "Povezava za sledenje", en: "Tracking link" }
});
var trackingEmailSentAtField = (name = "trackingEmailSentAt") => ({
  name,
  type: "date",
  label: { sl: "Sledenje poslano kupcu", en: "Tracking emailed" },
  admin: { readOnly: true, ...dt }
});
var postaFields = (names = {}, opts = {}) => [
  trackingNumberField(names.trackingNumber),
  trackingUrlField(names.trackingUrl),
  ...opts.sendTracking ? [trackingEmailSentAtField(names.trackingEmailSentAt)] : [],
  postaGroupField(names.group)
];
var postaPanelField = (name = "postaPanel", options = {}) => ({
  name,
  type: "ui",
  admin: {
    components: {
      Field: options.className || options.styles === false ? { path: PANEL_COMPONENT, clientProps: { className: options.className, styles: options.styles !== false } } : PANEL_COMPONENT
    }
  }
});
function hasField(fields, name) {
  for (const f of fields) {
    if (f.name === name && f.type !== "tabs") return true;
    if ((f.type === "row" || f.type === "collapsible") && hasField(f.fields ?? [], name)) return true;
    if (f.type === "tabs") {
      for (const tab of f.tabs ?? []) {
        if (tab.name) {
          if (tab.name === name) return true;
        } else if (hasField(tab.fields ?? [], name)) return true;
      }
    }
  }
  return false;
}

// src/payload/types.ts
var resolveOptions = (o) => ({
  collection: o.collection || "orders",
  mapOrder: o.mapOrder,
  config: o.config,
  access: o.access,
  sendTracking: o.sendTracking,
  email: o.email,
  hooks: o.hooks,
  addFields: o.addFields !== false,
  panel: o.panel !== false,
  panelOptions: typeof o.panel === "object" && o.panel ? o.panel : {},
  updateContext: o.updateContext ?? { postaUpdate: true },
  locale: o.locale ?? "auto",
  fields: {
    group: o.fields?.group || "posta",
    trackingNumber: o.fields?.trackingNumber || "trackingNumber",
    trackingUrl: o.fields?.trackingUrl || "trackingUrl",
    trackingEmailSentAt: o.fields?.trackingEmailSentAt || "trackingEmailSentAt"
  }
});

// src/payload/plugin.ts
var postaPlugin = (options) => (incoming) => {
  if (options.disabled) return incoming;
  if (typeof options?.mapOrder !== "function") throw new Error("@webnet/posta-slovenije: postaPlugin needs a mapOrder function.");
  if (options.email && !options.email.brand && !options.email.render) {
    throw new Error('@webnet/posta-slovenije: the "email" option needs a "brand" (for the built-in template) or a "render" function.');
  }
  const o = resolveOptions(options);
  const collections = incoming.collections ?? [];
  if (!collections.some((c) => c.slug === o.collection)) {
    throw new Error(`@webnet/posta-slovenije: collection "${o.collection}" not found. Set the "collection" option to your orders collection.`);
  }
  return {
    ...incoming,
    collections: collections.map((c) => {
      if (c.slug !== o.collection) return c;
      const fields = [...c.fields];
      if (o.addFields) {
        const F = o.fields;
        if (!hasField(fields, F.trackingNumber)) fields.push(trackingNumberField(F.trackingNumber));
        if (!hasField(fields, F.trackingUrl)) fields.push(trackingUrlField(F.trackingUrl));
        if ((o.sendTracking || o.email) && !hasField(fields, F.trackingEmailSentAt)) fields.push(trackingEmailSentAtField(F.trackingEmailSentAt));
        if (!hasField(fields, F.group)) fields.push(postaGroupField(F.group));
      }
      if (o.panel && !hasField(fields, "postaPanel")) fields.unshift(postaPanelField("postaPanel", o.panelOptions));
      return {
        ...c,
        fields,
        endpoints: c.endpoints === false ? false : [...c.endpoints ?? [], ...createEndpoints(o)]
      };
    })
  };
};

// src/payload/index.ts
var postaEndpoints = (options) => createEndpoints(resolveOptions(options));
export {
  PANEL_COMPONENT,
  hasField,
  postaEndpoints,
  postaFields,
  postaGroupField,
  postaPanelField,
  postaPlugin,
  resolveConfig,
  trackingEmailSentAtField,
  trackingNumberField,
  trackingUrlField
};
