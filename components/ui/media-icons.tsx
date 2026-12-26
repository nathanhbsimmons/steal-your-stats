import React from 'react'

/* Button icons drawn as SVG instead of text characters (▶ ❚❚ ⌕ ▾ …). The
   site's own fonts don't contain those characters, so they depended on a system
   font: Brave's fingerprinting protection can block that, and iOS can swap in an
   emoji. Sized in em and coloured by currentColor, so they inherit from text.
   `width` is in em and matches the character each icon replaced, so swapping
   them in moves nothing on the page. */

function Icon({ d, width = 1, stroke = false, style }: { d: string; width?: number; stroke?: boolean; style?: React.CSSProperties }) {
  // The span gives the icon a text baseline, so buttons and rows line up as they did with a character.
  return (
    <span className="ui-icon" style={style} aria-hidden="true">
      <svg
        width={`${width}em`}
        height="1em"
        viewBox={`0 0 ${24 * width} 24`}
        focusable="false"
        {...(stroke
          ? { fill: 'none', stroke: 'currentColor', strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round' }
          : { fill: 'currentColor' })}
      >
        <path d={d} />
      </svg>
    </span>
  )
}

export const PlayIcon = () => <Icon width={0.925} d="M2 1.3v22l19-11z" />
export const PauseIcon = () => <Icon width={0.925} d="M3 3h6v18H3zM13.2 3h6v18h-6z" />
export const PreviousIcon = () => <Icon width={1.85} d="M20 1.3v22l-19-11zM42 1.3v22l-19-11z" />
export const NextIcon = () => <Icon width={1.85} d="M2.4 1.3v22l19-11zM24.4 1.3v22l19-11z" />
export const ChevronUpIcon = () => <Icon width={0.6} d="M0 21h14.4L7.2 7.5z" />
export const ChevronDownIcon = () => <Icon width={0.6} d="M0 7.5h14.4L7.2 21z" />
export const CaretDownIcon = () => <Icon width={0.6} d="M2.4 10H12l-4.8 9z" />
// The old ⌕ was 0.6em wide and hard to see. This is larger but takes the same room.
export const SearchIcon = () => <Icon stroke style={{ margin: '0 -0.2em' }} d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L21 21" />
export const CheckIcon = () => <Icon stroke d="M4 12.5l5.5 5.5L20 6.5" />
export const MailIcon = () => <Icon stroke d="M3 5.5h18v13H3zM3 6.5l9 7 9-7" />
