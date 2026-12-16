export { postaPlugin } from './plugin'
import { createEndpoints } from './endpoints'
import { resolveOptions, type PostaPluginOptions } from './types'

/** The plugin's endpoints on their own — for wiring them into a collection by hand. Takes the same options as `postaPlugin`. */
export const postaEndpoints = (options: PostaPluginOptions) => createEndpoints(resolveOptions(options))

export { resolveConfig } from './endpoints'
export {
  hasField,
  PANEL_COMPONENT,
  postaFields,
  postaGroupField,
  postaPanelField,
  trackingEmailSentAtField,
  trackingNumberField,
  trackingUrlField,
} from './fields'
export type {
  HookArgs,
  HookResult,
  OrderShipment,
  PostaEmailOptions,
  PostaFieldNames,
  PostaPanelOptions,
  PostaPluginOptions,
  TrackingEmailContext,
} from './types'
