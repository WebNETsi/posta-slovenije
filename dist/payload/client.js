'use client';
"use client";

// src/payload/client.tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConfig, useDocumentInfo, useTranslation } from "@payloadcms/ui";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var T = {
  sl: {
    title: "Po\u0161iljka \xB7 Po\u0161ta Slovenije",
    testServer: "testni stre\u017Enik",
    popisToday: "Popis oddanih po\u0161iljk danes \u2197",
    emailPreview: "Predogled e-po\u0161te \u2197",
    to: "na",
    loading: "Nalagam po\u0161iljko \u2026",
    loadFailed: "Podatkov o po\u0161iljki ni bilo mogo\u010De nalo\u017Eiti:",
    notConfigured: "Po\u0161ta ni nastavljena \u2014 v .env vpi\u0161ite POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID in POSTA_POGODBA_ID.",
    stillProcessing: "Po\u0161ta podatke \u0161e obdeluje. \u010Cez nekaj sekund kliknite \xBBPreveri status\xAB.",
    done: "Opravljeno.",
    created: "Po\u0161iljka je ustvarjena. Natisnite spremnico.",
    cancelled: "Po\u0161iljka je stornirana.",
    gotNumber: "\u0160tevilka za sledenje je prejeta.",
    mailSent: "E-po\u0161ta poslana.",
    printFailed: "Nalepke ni bilo mogo\u010De natisniti:",
    trackingNumber: "\u0160tevilka za sledenje",
    typeN: "vrsta",
    cod: "odkupnina",
    submitted: "oddano",
    preparing: "Pripravljam \u2026",
    print: "Natisni nalepko",
    sheet: "4\xD7 na A4",
    track: "Sledenje \u2197",
    sentOn: "\u2713 \u0160tevilka poslana kupcu",
    notSent: "Kupec \u0161tevilke \u0161e ni prejel.",
    resendConfirm: "\u0160tevilka je \u017Ee bila poslana. Po\u0161ljem ponovno?",
    sending: "Po\u0161iljam \u2026",
    resend: "Po\u0161lji ponovno",
    send: "Po\u0161lji \u0161tevilko za sledenje kupcu",
    cancelConfirm: (n) => `Storniram po\u0161iljko ${n} pri Po\u0161ti? Spremnica postane neveljavna.`,
    cancelling: "Storniram \u2026",
    cancel: "Storniraj po\u0161iljko",
    processing: "Po\u0161ta podatke \u0161e obdeluje",
    checking: "Preverjam \u2026",
    check: "Preveri status",
    lastFailed: "Zadnja oddaja ni uspela:",
    wasCancelled: (n, d) => `Po\u0161iljka ${n} je bila stornirana ${d}. Lahko ustvarite novo.`,
    manualNumber: "Ro\u010Dno vpisana \u0161tevilka za sledenje:",
    parcelType: "Vrsta po\u0161iljke",
    upTo: "do",
    weight: "Masa paketa (g)",
    tooHeavy: (label, max) => `${label} sprejme najve\u010D ${max} g \u2014 izberite ve\u010Djo vrsto.`,
    codBox: "Odkupnina (po povzetju)",
    codAmount: "Znesek odkupnine (\u20AC)",
    valueBox: "Ozna\u010Dena vrednost",
    value: "Vrednost (\u20AC)",
    codReminder: "Naro\u010Dilo je po povzetju \u2014 ali naj bo odkupnina vklju\u010Dena?",
    addressee: "Naslovnik",
    phoneShort: "tel.",
    missing: "manjka",
    name: "Ime in priimek / naziv",
    name2: "Dodatni naziv (podjetje)",
    street: "Ulica in hi\u0161na \u0161tevilka",
    postalCode: "Po\u0161tna \u0161t.",
    post: "Naziv po\u0161te",
    country: "Dr\u017Eava",
    phone: "Telefon (za SMS obvestila in kurirja)",
    email: "E-po\u0161ta",
    notify: "Po\u0161ta naj kupca obve\u0161\u010Da tudi po e-po\u0161ti (SMS gre na telefon)",
    submitting: "Oddajam na Po\u0161to \u2026",
    create: "Ustvari po\u0161iljko in spremnico",
    sameDay: "Podatke oddajte na dan, ko paket predate po\u0161ti."
  },
  en: {
    title: "Shipment \xB7 Po\u0161ta Slovenije",
    testServer: "test server",
    popisToday: "Today\u2019s handover list (popis) \u2197",
    emailPreview: "E-mail preview \u2197",
    to: "to",
    loading: "Loading the shipment \u2026",
    loadFailed: "The shipment data could not be loaded:",
    notConfigured: "Po\u0161ta is not configured \u2014 set POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID and POSTA_POGODBA_ID in .env.",
    stillProcessing: "Po\u0161ta is still processing the data. Click \u201CCheck status\u201D in a few seconds.",
    done: "Done.",
    created: "The shipment is created. Print the label.",
    cancelled: "The shipment is cancelled.",
    gotNumber: "The tracking number has arrived.",
    mailSent: "E-mail sent.",
    printFailed: "The label could not be printed:",
    trackingNumber: "Tracking number",
    typeN: "type",
    cod: "COD",
    submitted: "submitted",
    preparing: "Preparing \u2026",
    print: "Print label",
    sheet: "4\xD7 on A4",
    track: "Tracking \u2197",
    sentOn: "\u2713 Number sent to the customer",
    notSent: "The customer has not received the number yet.",
    resendConfirm: "The number was already sent. Send it again?",
    sending: "Sending \u2026",
    resend: "Send again",
    send: "Send the tracking number to the customer",
    cancelConfirm: (n) => `Cancel shipment ${n} at Po\u0161ta? The label becomes void.`,
    cancelling: "Cancelling \u2026",
    cancel: "Cancel shipment",
    processing: "Po\u0161ta is still processing the data",
    checking: "Checking \u2026",
    check: "Check status",
    lastFailed: "The last submission failed:",
    wasCancelled: (n, d) => `Shipment ${n} was cancelled ${d}. You can create a new one.`,
    manualNumber: "Manually entered tracking number:",
    parcelType: "Parcel type",
    upTo: "up to",
    weight: "Parcel weight (g)",
    tooHeavy: (label, max) => `${label} takes at most ${max} g \u2014 choose a larger type.`,
    codBox: "Cash on delivery",
    codAmount: "COD amount (\u20AC)",
    valueBox: "Declared value",
    value: "Value (\u20AC)",
    codReminder: "This order is paid on delivery \u2014 should COD be included?",
    addressee: "Addressee",
    phoneShort: "tel.",
    missing: "missing",
    name: "Name",
    name2: "Second line (company)",
    street: "Street and house number",
    postalCode: "Postal code",
    post: "Post office / town",
    country: "Country",
    phone: "Phone (for SMS notifications and the courier)",
    email: "E-mail",
    notify: "Let Po\u0161ta notify the customer by e-mail too (SMS goes to the phone)",
    submitting: "Submitting to Po\u0161ta \u2026",
    create: "Create shipment and label",
    sameDay: "Submit the data on the day you hand the parcel to Po\u0161ta."
  }
};
var RULES = [
  [".wps", "--wps-bg:var(--theme-elevation-50);--wps-border:var(--theme-elevation-150);--wps-radius:4px;--wps-text:var(--theme-text);--wps-muted:var(--theme-elevation-600);--wps-accent:var(--theme-elevation-900);--wps-on-accent:var(--theme-elevation-0);--wps-danger:var(--theme-error-500,#c9302c);--wps-field-bg:var(--theme-input-bg,var(--theme-elevation-0));--wps-field-border:var(--theme-elevation-250);--wps-font:inherit;margin:0 0 28px;padding:18px 20px;border:1px solid var(--wps-border);border-radius:var(--wps-radius);background:var(--wps-bg);color:var(--wps-text);font-family:var(--wps-font);display:flex;flex-direction:column;gap:14px;font-size:14px"],
  [".wps h4", "margin:0;font-size:16px;font-weight:700"],
  [".wps-head", "display:flex;align-items:center;gap:12px;flex-wrap:wrap"],
  [".wps-head-links", "margin-left:auto;display:flex;gap:14px;flex-wrap:wrap"],
  [".wps-link", "color:inherit;text-decoration:underline;font-size:13px"],
  [".wps-badge", "padding:2px 8px;border-radius:99px;font-size:12px;font-weight:600;background:var(--theme-warning-150,#fde9c0);color:var(--theme-warning-800,#7a4b00)"],
  [".wps-msg", "padding:10px 12px;border-radius:var(--wps-radius);border:1px solid var(--theme-elevation-200)"],
  [".wps-msg-ok", "border-color:var(--theme-success-400,#3fa873);background:var(--theme-success-100,#e3f6ec)"],
  [".wps-msg-err", "border-color:var(--theme-error-400,#d9534f);background:var(--theme-error-100,#fbe6e5)"],
  [".wps-msg-info", "border-color:var(--theme-warning-400,#e0a030);background:var(--theme-warning-100,#fdf3dc)"],
  [".wps-mut", "margin:0;color:var(--wps-muted);font-size:13px"],
  [".wps-warn", "color:var(--wps-danger)"],
  [".wps-parcel,.wps-form", "display:flex;flex-direction:column;gap:12px"],
  [".wps-tn", "display:flex;flex-direction:column;gap:2px"],
  [".wps-tn span", "font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--wps-muted)"],
  [".wps-tn strong", "font-size:22px;letter-spacing:.02em"],
  [".wps-tn small", "color:var(--wps-muted)"],
  [".wps-actions", "display:flex;align-items:center;gap:8px;flex-wrap:wrap"],
  [".wps-btn", "display:inline-flex;align-items:center;padding:8px 14px;border:1px solid var(--wps-field-border);border-radius:var(--wps-radius);background:var(--theme-elevation-0);color:var(--wps-text);font:inherit;font-weight:600;cursor:pointer;text-decoration:none;align-self:flex-start"],
  [".wps-btn:hover", "border-color:var(--theme-elevation-500)"],
  [".wps-btn:disabled", "opacity:.55;cursor:default"],
  [".wps-primary", "background:var(--wps-accent);border-color:var(--wps-accent);color:var(--wps-on-accent)"],
  [".wps-danger", "border-color:var(--wps-danger);color:var(--wps-danger)"],
  [".wps-mail", "display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--wps-border)"],
  [".wps-mail p", "margin:0"],
  [".wps-row", "display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end"],
  [".wps-row>label", "flex:1 1 180px"],
  [".wps-row>label.wps-narrow", "flex:0 1 110px"],
  [".wps label", "display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600"],
  [".wps label small", "font-weight:400;color:var(--wps-muted)"],
  [".wps label.wps-check", "flex-direction:row;align-items:center;gap:8px;font-weight:400;flex:0 1 auto"],
  [".wps input:not([type=checkbox]),.wps select", "padding:8px 10px;border:1px solid var(--wps-field-border);border-radius:var(--wps-radius);background:var(--wps-field-bg);color:var(--wps-text);font:inherit;font-weight:400;width:100%"],
  [".wps input[readonly]", "opacity:.7"],
  [".wps-services", "display:flex;flex-direction:column;gap:6px"],
  [".wps code", "font-size:12px;padding:1px 5px;border-radius:3px;background:var(--theme-elevation-100)"],
  [".wps-addr", "border:1px solid var(--wps-border);border-radius:var(--wps-radius);padding:10px 12px"],
  [".wps-addr summary", "cursor:pointer"],
  [".wps-addr[open] summary", "margin-bottom:12px"],
  [".wps-addr .wps-row", "margin-bottom:10px"]
];
var CSS = RULES.map(([selector, rules]) => `${selector}{${rules}}`).join("\n");
function PostaPanel({ className, styles } = {}) {
  const { id, collectionSlug } = useDocumentInfo();
  const { config } = useConfig();
  const { i18n } = useTranslation();
  const lang = String(i18n?.language ?? "sl").toLowerCase().startsWith("sl") ? "sl" : "en";
  const t = T[lang];
  const nf = lang === "sl" ? "sl-SI" : "en-GB";
  const eur = (n) => new Intl.NumberFormat(nf, { style: "currency", currency: "EUR" }).format(Number(n) || 0);
  const when = (d) => d ? new Date(d).toLocaleString(nf, { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "\u2014";
  const base = `${config?.serverURL ?? ""}${config?.routes?.api ?? "/api"}/${collectionSlug}`;
  const api = `${base}/${id}/posta`;
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState(null);
  const [codOn, setCodOn] = useState(false);
  const [valueOn, setValueOn] = useState(false);
  const [addrOpen, setAddrOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const load = useCallback(async () => {
    if (!id || !collectionSlug) return;
    try {
      const r = await fetch(api, { credentials: "include" });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || r.statusText);
      setData(d);
      if (d.defaults) {
        setForm(d.defaults);
        setCodOn(Number(d.defaults.codAmount) > 0);
        setAddrOpen(!d.defaults.addressee.phone || !d.defaults.addressee.post);
        setValueOn(false);
      }
    } catch (e) {
      setLoadError(e.message);
    }
  }, [api, id, collectionSlug]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (key, url, init = {}, okText) => {
    setBusy(key);
    setMsg(null);
    try {
      const r = await fetch(url, { credentials: "include", ...init });
      const d = await r.json().catch(() => ({}));
      if (r.status === 202) {
        setMsg({ tone: "info", text: d.warning || t.stillProcessing });
        setTimeout(() => window.location.reload(), 1500);
        return;
      }
      if (!r.ok) throw new Error(d?.error || r.statusText);
      setMsg({ tone: "ok", text: okText || t.done });
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      setMsg({ tone: "err", text: e.message });
      void load();
    } finally {
      setBusy("");
    }
  };
  const printPdf = async (url) => {
    setPrinting(true);
    setMsg(null);
    try {
      const r = await fetch(url, { credentials: "include" });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d?.error || r.statusText);
      }
      const blobUrl = URL.createObjectURL(await r.blob());
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
      frame.src = blobUrl;
      frame.onload = () => setTimeout(() => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          window.open(blobUrl, "_blank");
        }
        setTimeout(() => {
          frame.remove();
          URL.revokeObjectURL(blobUrl);
        }, 6e4);
      }, 400);
      document.body.appendChild(frame);
    } catch (e) {
      setMsg({ tone: "err", text: `${t.printFailed} ${e.message}` });
    } finally {
      setPrinting(false);
    }
  };
  const types = data?.types ?? [];
  const chosenType = useMemo(() => types.find((x) => x.id === Number(form?.parcelType)), [types, form?.parcelType]);
  if (!id) return null;
  const shell = (children) => /* @__PURE__ */ jsxs("section", { className: className ? `wps ${className}` : "wps", children: [
    styles !== false && /* @__PURE__ */ jsx("style", { children: CSS }),
    children
  ] });
  if (loadError) {
    return shell(
      /* @__PURE__ */ jsxs("div", { className: "wps-msg wps-msg-err", children: [
        t.loadFailed,
        " ",
        loadError
      ] })
    );
  }
  if (!data) return shell(/* @__PURE__ */ jsx("p", { className: "wps-mut", children: t.loading }));
  const state = data.state ?? {};
  const p = state.posta ?? {};
  const hasParcel = Boolean(state.trackingNumber) && p.status === "ok";
  const fmt = String(data.labelFormat || "a5");
  const recipient = data.defaults?.addressee?.email ?? "";
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const head = /* @__PURE__ */ jsxs("div", { className: "wps-head", children: [
    /* @__PURE__ */ jsx("h4", { children: t.title }),
    data.configured && data.test && /* @__PURE__ */ jsx("span", { className: "wps-badge", children: t.testServer }),
    /* @__PURE__ */ jsxs("span", { className: "wps-head-links", children: [
      data.canPreviewEmail && /* @__PURE__ */ jsx("a", { className: "wps-link", href: `${api}/email-preview`, target: "_blank", rel: "noreferrer", children: t.emailPreview }),
      data.configured && /* @__PURE__ */ jsx("a", { className: "wps-link", href: `${base}/posta/popis?date=${today}`, target: "_blank", rel: "noreferrer", children: t.popisToday })
    ] })
  ] });
  const note = msg && /* @__PURE__ */ jsx("div", { className: `wps-msg wps-msg-${msg.tone}`, children: msg.text });
  if (!data.configured) {
    return shell(
      /* @__PURE__ */ jsxs(Fragment, { children: [
        head,
        /* @__PURE__ */ jsx("p", { className: "wps-mut", children: t.notConfigured })
      ] })
    );
  }
  if (hasParcel) {
    return shell(
      /* @__PURE__ */ jsxs(Fragment, { children: [
        head,
        note,
        /* @__PURE__ */ jsxs("div", { className: "wps-parcel", children: [
          /* @__PURE__ */ jsxs("div", { className: "wps-tn", children: [
            /* @__PURE__ */ jsx("span", { children: t.trackingNumber }),
            /* @__PURE__ */ jsx("strong", { children: state.trackingNumber }),
            /* @__PURE__ */ jsxs("small", { children: [
              types.find((x) => x.id === p.parcelType)?.label ?? `${t.typeN} ${p.parcelType}`,
              " \xB7 ",
              p.weightGrams,
              " g",
              p.codAmount > 0 ? ` \xB7 ${t.cod} ${eur(p.codAmount)}` : "",
              p.services ? ` \xB7 ${p.services}` : "",
              " \xB7 ",
              t.submitted,
              " ",
              when(p.submittedAt)
            ] })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "wps-actions", children: [
            /* @__PURE__ */ jsx("button", { type: "button", className: "wps-btn wps-primary", disabled: printing, onClick: () => printPdf(`${api}/label?format=${fmt}`), children: printing ? t.preparing : `${t.print} (${fmt.toUpperCase()})` }),
            /* @__PURE__ */ jsx("a", { className: "wps-btn", href: `${api}/label?format=a5`, target: "_blank", rel: "noreferrer", children: "PDF A5" }),
            /* @__PURE__ */ jsx("a", { className: "wps-btn", href: `${api}/label?format=a6`, target: "_blank", rel: "noreferrer", children: "A6" }),
            /* @__PURE__ */ jsx("a", { className: "wps-btn", href: `${api}/label?format=a4`, target: "_blank", rel: "noreferrer", children: t.sheet }),
            state.trackingUrl && /* @__PURE__ */ jsx("a", { className: "wps-btn", href: state.trackingUrl, target: "_blank", rel: "noreferrer", children: t.track })
          ] }),
          data.canSendTracking && /* @__PURE__ */ jsxs("div", { className: "wps-mail", children: [
            state.trackingEmailSentAt ? /* @__PURE__ */ jsxs("p", { children: [
              t.sentOn,
              " ",
              when(state.trackingEmailSentAt),
              recipient ? ` ${t.to} ${recipient}` : "",
              "."
            ] }) : /* @__PURE__ */ jsx("p", { className: "wps-mut", children: t.notSent }),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                className: `wps-btn ${state.trackingEmailSentAt ? "" : "wps-primary"}`,
                disabled: !!busy,
                onClick: () => (!state.trackingEmailSentAt || window.confirm(t.resendConfirm)) && act("mail", `${api}/send-tracking`, { method: "POST" }, data.trackingSentMessage || t.mailSent),
                children: busy === "mail" ? t.sending : state.trackingEmailSentAt ? t.resend : t.send
              }
            ),
            data.trackingNote && /* @__PURE__ */ jsx("p", { className: "wps-mut", children: data.trackingNote })
          ] }),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "wps-btn wps-danger",
              disabled: !!busy,
              onClick: () => window.confirm(t.cancelConfirm(state.trackingNumber)) && act("cancel", `${api}/cancel`, { method: "POST" }, t.cancelled),
              children: busy === "cancel" ? t.cancelling : t.cancel
            }
          )
        ] })
      ] })
    );
  }
  if (p.status === "processing") {
    return shell(
      /* @__PURE__ */ jsxs(Fragment, { children: [
        head,
        note,
        /* @__PURE__ */ jsxs("div", { className: "wps-parcel", children: [
          /* @__PURE__ */ jsxs("p", { className: "wps-mut", children: [
            t.processing,
            " (",
            t.submitted,
            " ",
            when(p.submittedAt),
            ")."
          ] }),
          /* @__PURE__ */ jsx("button", { type: "button", className: "wps-btn wps-primary", disabled: !!busy, onClick: () => act("refresh", `${api}/refresh`, { method: "POST" }, t.gotNumber), children: busy === "refresh" ? t.checking : t.check })
        ] })
      ] })
    );
  }
  if (!form) return shell(head);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setA = (k, v) => setForm((f) => ({ ...f, addressee: { ...f.addressee, [k]: v } }));
  const domestic = String(form.addressee.country).toUpperCase() === "SI";
  const services = data.services.filter((s) => s.types.includes(Number(form.parcelType)));
  const toggleService = (code) => setForm((f) => ({ ...f, services: f.services.includes(code) ? f.services.filter((c) => c !== code) : [...f.services, code] }));
  const create = () => act(
    "create",
    api,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        codAmount: codOn ? Number(form.codAmount) : 0,
        declaredValue: valueOn ? Number(form.declaredValue) : 0
      })
    },
    t.created
  );
  return shell(
    /* @__PURE__ */ jsxs(Fragment, { children: [
      head,
      note,
      /* @__PURE__ */ jsxs("div", { className: "wps-form", children: [
        p.status === "error" && p.error && /* @__PURE__ */ jsxs("div", { className: "wps-msg wps-msg-err", children: [
          t.lastFailed,
          " ",
          p.error
        ] }),
        p.status === "cancelled" && /* @__PURE__ */ jsx("p", { className: "wps-mut", children: t.wasCancelled(p.cancelledNumber, when(p.cancelledAt)) }),
        state.trackingNumber && p.status !== "ok" && /* @__PURE__ */ jsxs("p", { className: "wps-mut", children: [
          t.manualNumber,
          " ",
          state.trackingNumber
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "wps-row", children: [
          /* @__PURE__ */ jsxs("label", { children: [
            t.parcelType,
            /* @__PURE__ */ jsx("select", { value: form.parcelType, onChange: (e) => set("parcelType", Number(e.target.value)), children: types.filter((x) => x.domestic === domestic).map((x) => /* @__PURE__ */ jsxs("option", { value: x.id, children: [
              x.label,
              " (",
              t.upTo,
              " ",
              (x.maxGrams / 1e3).toLocaleString(nf),
              " kg)"
            ] }, x.id)) })
          ] }),
          /* @__PURE__ */ jsxs("label", { children: [
            t.weight,
            /* @__PURE__ */ jsx("input", { type: "number", min: 1, value: form.weightGrams, onChange: (e) => set("weightGrams", Number(e.target.value)) }),
            data.weightNote && /* @__PURE__ */ jsx("small", { children: data.weightNote })
          ] })
        ] }),
        chosenType && form.weightGrams > chosenType.maxGrams && /* @__PURE__ */ jsx("div", { className: "wps-msg wps-msg-err", children: t.tooHeavy(chosenType.label, chosenType.maxGrams) }),
        /* @__PURE__ */ jsxs("div", { className: "wps-row", children: [
          /* @__PURE__ */ jsxs("label", { className: "wps-check", children: [
            /* @__PURE__ */ jsx("input", { type: "checkbox", checked: codOn, disabled: !domestic, onChange: (e) => setCodOn(e.target.checked) }),
            t.codBox
          ] }),
          codOn && /* @__PURE__ */ jsxs("label", { children: [
            t.codAmount,
            /* @__PURE__ */ jsx("input", { type: "number", step: "0.01", min: 0, value: form.codAmount, onChange: (e) => set("codAmount", e.target.value) })
          ] }),
          /* @__PURE__ */ jsxs("label", { className: "wps-check", children: [
            /* @__PURE__ */ jsx("input", { type: "checkbox", checked: valueOn, onChange: (e) => setValueOn(e.target.checked) }),
            t.valueBox
          ] }),
          valueOn && /* @__PURE__ */ jsxs("label", { children: [
            t.value,
            /* @__PURE__ */ jsx("input", { type: "number", step: "0.01", min: 0, value: form.declaredValue, onChange: (e) => set("declaredValue", e.target.value) })
          ] })
        ] }),
        data.payOnDelivery && !codOn && domestic && /* @__PURE__ */ jsx("div", { className: "wps-msg wps-msg-info", children: t.codReminder }),
        services.length > 0 && /* @__PURE__ */ jsx("div", { className: "wps-services", children: services.map((s) => /* @__PURE__ */ jsxs("label", { className: "wps-check", children: [
          /* @__PURE__ */ jsx("input", { type: "checkbox", checked: form.services.includes(s.code), onChange: () => toggleService(s.code) }),
          s.label,
          " ",
          /* @__PURE__ */ jsx("code", { children: s.code })
        ] }, s.code)) }),
        /* @__PURE__ */ jsxs("details", { className: "wps-addr", open: addrOpen, onToggle: (e) => setAddrOpen(e.target.open), children: [
          /* @__PURE__ */ jsxs("summary", { children: [
            t.addressee,
            ": ",
            form.addressee.name,
            ", ",
            form.addressee.street,
            ", ",
            form.addressee.postalCode,
            " ",
            form.addressee.post,
            " \xB7 ",
            t.phoneShort,
            " ",
            form.addressee.phone || /* @__PURE__ */ jsx("b", { className: "wps-warn", children: t.missing })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "wps-row", children: [
            /* @__PURE__ */ jsxs("label", { children: [
              t.name,
              /* @__PURE__ */ jsx("input", { value: form.addressee.name, onChange: (e) => setA("name", e.target.value) })
            ] }),
            /* @__PURE__ */ jsxs("label", { children: [
              t.name2,
              /* @__PURE__ */ jsx("input", { value: form.addressee.name2, onChange: (e) => setA("name2", e.target.value) })
            ] })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "wps-row", children: [
            /* @__PURE__ */ jsxs("label", { children: [
              t.street,
              /* @__PURE__ */ jsx("input", { value: form.addressee.street, onChange: (e) => setA("street", e.target.value) })
            ] }),
            /* @__PURE__ */ jsxs("label", { className: "wps-narrow", children: [
              t.postalCode,
              /* @__PURE__ */ jsx("input", { value: form.addressee.postalCode, onChange: (e) => setA("postalCode", e.target.value) })
            ] }),
            /* @__PURE__ */ jsxs("label", { children: [
              t.post,
              /* @__PURE__ */ jsx("input", { value: form.addressee.post, onChange: (e) => setA("post", e.target.value) })
            ] }),
            /* @__PURE__ */ jsxs("label", { className: "wps-narrow", children: [
              t.country,
              /* @__PURE__ */ jsx("input", { value: form.addressee.country, readOnly: true })
            ] })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "wps-row", children: [
            /* @__PURE__ */ jsxs("label", { children: [
              t.phone,
              /* @__PURE__ */ jsx("input", { value: form.addressee.phone, onChange: (e) => setA("phone", e.target.value) })
            ] }),
            /* @__PURE__ */ jsxs("label", { children: [
              t.email,
              /* @__PURE__ */ jsx("input", { value: form.addressee.email, onChange: (e) => setA("email", e.target.value) })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("label", { className: "wps-check", children: [
          /* @__PURE__ */ jsx("input", { type: "checkbox", checked: form.notifyEmail, onChange: (e) => set("notifyEmail", e.target.checked) }),
          t.notify
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "wps-actions", children: [
          /* @__PURE__ */ jsx("button", { type: "button", className: "wps-btn wps-primary", disabled: !!busy, onClick: create, children: busy === "create" ? t.submitting : t.create }),
          /* @__PURE__ */ jsx("span", { className: "wps-mut", children: t.sameDay })
        ] })
      ] })
    ] })
  );
}
var client_default = PostaPanel;
export {
  PostaPanel,
  client_default as default
};
