/**
 * When MobileShell shows instead of the desktop pages: narrow windows, and phones held
 * sideways, which are wider than 767px but too short for the desktop header and player.
 * The width limit keeps larger windows out. app/mobile.css and app/touch.css repeat this query,
 * because CSS can't import it.
 */
export const PHONE_LAYOUT = '(max-width: 767px), (max-width: 1100px) and (max-height: 500px) and (pointer: coarse)'

export const isPhoneLayout = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(PHONE_LAYOUT).matches

/**
 * A phone held sideways, wide enough for one bar with the player beside the tabs. The deck
 * opens as a panel above the player there. app/touch.css repeats this query.
 */
export const ONE_BAR = '(min-width: 540px) and (max-width: 1100px) and (max-height: 500px) and (pointer: coarse)'
