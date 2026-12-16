import * as payload from 'payload';
import { PayloadRequest, Plugin, Field } from 'payload';
import { PostaConfig, Addressee, EmailBrand, TrackingEmailTextOverrides, ShipmentInput, ShipmentResult } from '../index.js';

type Doc = Record<string, any>;
/** What `mapOrder` tells the plugin about an order. Everything is a default the staff can still change in the form. */
type OrderShipment = {
    /** Who the parcel goes to. `country` is ISO alpha-2 (default SI). */
    addressee: Partial<Addressee>;
    /** Suggested parcel weight in grams, packaging included. */
    weightGrams?: number;
    /** Cash on delivery to collect (0 / undefined = none). */
    codAmount?: number;
    /** Suggested declared value (V). The box starts unticked; this is the amount offered when it is ticked. */
    declaredValue?: number;
    /** Parcel type id — default: the smallest MojPaket for the weight (or the international type). */
    parcelType?: number;
    /** Optional services ticked by default (codes from OPTIONAL_SERVICES). */
    services?: string[];
    /** Shown on Pošta tracking and on the COD payment. Default `Narocilo <id>`. */
    reference?: string;
    /** Invoice number for parcels abroad. Default: the order id. */
    invoice?: string;
    /** Let Pošta notify the customer by e-mail too. Default true. */
    notifyEmail?: boolean;
    /** A short note under the weight field, e.g. "some items have no weight — weigh the parcel". */
    weightNote?: string;
    /** True when the customer chose to pay on delivery — the form then reminds staff if COD is unticked. */
    payOnDelivery?: boolean;
    /** A note under the "send tracking number" button, e.g. what happens to the order status. */
    trackingNote?: string;
    /** Shown after the tracking e-mail was sent, instead of the plain "E-mail sent." */
    trackingSentMessage?: string;
};
/** What a custom e-mail template receives. */
type TrackingEmailContext = HookArgs & {
    trackingNumber: string;
    trackingUrl: string;
    /** Language the e-mail should be in (from `email.locale`, else the order's `locale` field, else 'sl'). */
    locale: string;
    brand: EmailBrand;
    /** Cash on delivery stored with the shipment (0 when none). */
    codAmount: number;
    orderNumber: string | number;
    /** True when rendering the preview, not sending. */
    preview: boolean;
};
type PostaEmailOptions = {
    /**
     * Look of the built-in template: logo, colours, font, footer. May depend on
     * the order (one brand per language / domain). Required unless you `render`
     * the e-mail yourself.
     */
    brand?: EmailBrand | ((args: {
        order: Doc;
        req: PayloadRequest;
        locale: string;
    }) => EmailBrand | Promise<EmailBrand>);
    /** Recipient. Default: the order's `email` field. */
    to?: (args: {
        order: Doc;
        req: PayloadRequest;
    }) => string | undefined | null;
    /** Language of the e-mail. Default: the order's `locale` field, else 'sl'. */
    locale?: (args: {
        order: Doc;
        req: PayloadRequest;
    }) => string | undefined | null;
    /** Number shown as "Order #…". Default: the order id. */
    orderNumber?: (args: {
        order: Doc;
    }) => string | number;
    /** Change or add texts per language: `{ sl: { heading: '…' } }`. */
    texts?: TrackingEmailTextOverrides;
    from?: string;
    replyTo?: string;
    bcc?: string | string[];
    /**
     * Replace the built-in template with your own HTML. Everything else (recipient,
     * sending, preview, `trackingEmailSentAt`) stays with the plugin.
     */
    render?: (ctx: TrackingEmailContext) => {
        subject: string;
        html: string;
        text?: string;
    } | Promise<{
        subject: string;
        html: string;
        text?: string;
    }>;
    /** After the e-mail went out. Return extra order fields (e.g. `{ status: 'shipped' }`) to save them. */
    afterSend?: (ctx: TrackingEmailContext) => HookResult;
};
type PostaPanelOptions = {
    /** Extra class on the panel's root element, for your admin CSS. */
    className?: string;
    /** Set false to drop the built-in stylesheet entirely and style the `wps-*` classes yourself. Default true. */
    styles?: boolean;
};
type HookArgs = {
    order: Doc;
    req: PayloadRequest;
    config: PostaConfig;
};
/** A hook may return extra order fields; they are saved in the same update. */
type HookResult = void | Doc | Promise<void | Doc>;
type PostaFieldNames = {
    /** Group field that stores the submission (guid, status, …). Default `posta`. */
    group: string;
    /** Default `trackingNumber`. */
    trackingNumber: string;
    /** Default `trackingUrl`. */
    trackingUrl: string;
    /** Only used with `sendTracking`. Default `trackingEmailSentAt`. */
    trackingEmailSentAt: string;
};
type PostaPluginOptions = {
    /** Slug of the collection that holds orders. Default `orders`. */
    collection?: string;
    /** Turns one of your orders into shipment defaults. The only required option. */
    mapOrder: (args: {
        order: Doc;
        req: PayloadRequest;
    }) => OrderShipment | Promise<OrderShipment>;
    /**
     * Pošta credentials: a config, or a function returning one (or null when not
     * set up). Default: `configFromEnv()` — the POSTA_* variables.
     */
    config?: PostaConfig | null | (() => PostaConfig | null | Promise<PostaConfig | null>);
    /**
     * Who may use the endpoints. Default: whoever passes the collection's own
     * `update` access for that order.
     */
    access?: (args: {
        req: PayloadRequest;
        id?: string | number;
    }) => boolean | Promise<boolean>;
    /** Rename the fields the plugin reads and writes. They must be top-level (tabs, rows and collapsibles are fine). */
    fields?: Partial<PostaFieldNames>;
    /** Add the fields that are missing from the collection. Default true. */
    addFields?: boolean;
    /** Add the admin panel above the order's fields. Default true; set false and place `postaPanelField()` yourself. An object themes it. */
    panel?: boolean | PostaPanelOptions;
    /**
     * Let the plugin send the tracking e-mail: a built-in, brandable template in
     * sl / en / de / hr / sr / mk, or your own HTML through `render`. Sent with
     * Payload's e-mail adapter. Adds the "send tracking number" button and an
     * e-mail preview to the panel.
     */
    email?: PostaEmailOptions;
    /**
     * Send the tracking number yourself, bypassing `email` altogether (another
     * mailer, SMS, …). When given, the panel shows the "send tracking number"
     * button; the time is stored in `trackingEmailSentAt`. Return extra order
     * fields (e.g. `{ status: 'shipped' }`) to save them too.
     */
    sendTracking?: (args: HookArgs & {
        trackingNumber: string;
        trackingUrl: string;
    }) => HookResult;
    hooks?: {
        /** Before anything is sent — throw to stop, with a message for the staff. */
        beforeCreate?: (args: HookArgs & {
            input: ShipmentInput;
        }) => void | Promise<void>;
        /** Pošta returned the tracking number. */
        afterCreate?: (args: HookArgs & {
            input?: ShipmentInput;
            result: ShipmentResult;
        }) => HookResult;
        /** The parcel was storno-ed. */
        afterCancel?: (args: HookArgs & {
            trackingNumber: string;
        }) => HookResult;
    };
    /** Passed as `context` on every order update the plugin makes, so your hooks can tell them apart. Default `{ postaUpdate: true }`. */
    updateContext?: Record<string, unknown>;
    /** Language of messages: follow the admin language (default), or force one. */
    locale?: 'auto' | 'sl' | 'en';
    /** Leave the collection untouched (e.g. in an environment without Pošta). */
    disabled?: boolean;
};
type ResolvedOptions = Required<Pick<PostaPluginOptions, 'collection' | 'mapOrder' | 'addFields' | 'updateContext' | 'locale'>> & Pick<PostaPluginOptions, 'config' | 'access' | 'sendTracking' | 'hooks' | 'email'> & {
    fields: PostaFieldNames;
    panel: boolean;
    panelOptions: PostaPanelOptions;
};

/**
 * Adds Pošta Slovenije shipping to an orders collection: the fields that store
 * a submission, the endpoints that talk to Pošta, and a panel on the order
 * screen to create the shipment, print the label, storno it and (optionally)
 * e-mail the tracking number.
 */
declare const postaPlugin: (options: PostaPluginOptions) => Plugin;

declare function resolveConfig(o: Pick<ResolvedOptions, 'config'>): Promise<PostaConfig | null>;

declare const PANEL_COMPONENT = "@webnet/posta-slovenije/payload/client#PostaPanel";
/**
 * The group that stores a submission. Written by the endpoints, read-only in
 * the admin. `status` is processing | ok | error | cancelled — text on purpose:
 * a select would be a Postgres enum and a migration every time it changes.
 */
declare const postaGroupField: (name?: string) => Field;
declare const trackingNumberField: (name?: string) => Field;
declare const trackingUrlField: (name?: string) => Field;
declare const trackingEmailSentAtField: (name?: string) => Field;
/** Every data field the plugin uses — for placing them yourself (e.g. inside a tab) with `addFields: false`. */
declare const postaFields: (names?: Partial<PostaFieldNames>, opts?: {
    sendTracking?: boolean;
}) => Field[];
/** The admin panel as a UI field — for placing it yourself with `panel: false`. */
declare const postaPanelField: (name?: string, options?: PostaPanelOptions) => Field;
/**
 * Is a field called `name` already at the document's top level? Looks through
 * the containers that do not nest data: rows, collapsibles and unnamed tabs.
 */
declare function hasField(fields: Field[], name: string): boolean;

/** The plugin's endpoints on their own — for wiring them into a collection by hand. Takes the same options as `postaPlugin`. */
declare const postaEndpoints: (options: PostaPluginOptions) => payload.Endpoint[];

export { type HookArgs, type HookResult, type OrderShipment, PANEL_COMPONENT, type PostaEmailOptions, type PostaFieldNames, type PostaPanelOptions, type PostaPluginOptions, type TrackingEmailContext, hasField, postaEndpoints, postaFields, postaGroupField, postaPanelField, postaPlugin, resolveConfig, trackingEmailSentAtField, trackingNumberField, trackingUrlField };
