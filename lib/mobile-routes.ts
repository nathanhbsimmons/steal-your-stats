/**
 * In the phone layout (lib/phone-layout.ts), MobileShell draws its own screen for these routes. Every other
 * route shows its ordinary page between the phone header and the tab bar, laid
 * out by the PHONE PAGES section of app/mobile.css.
 */
export function hasMobileScreen(pathname: string): boolean {
  return ['/', '/songs', '/stats', '/support'].includes(pathname)
    || ['/show/', '/song/', '/shows', '/search'].some(prefix => pathname.startsWith(prefix))
}
