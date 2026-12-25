import React from 'react'

/* Button icons drawn as SVG instead of text characters (▶ ❚❚ ⌕ ▾ …). The
   site's own fonts don't contain those characters, so they depended on a system
   font: Brave's fingerprinting protection can block that, and iOS can swap in an
   emoji. Sized in em and coloured by currentColor, so they inherit from text. */

function Icon({ d, stroke = false }: { d: string; stroke?: boolean }) {
  return (
    <svg
      className="ui-icon"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      {...(stroke
        ? { fill: 'none', stroke: 'currentColor', strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round' }
        : { fill: 'currentColor' })}
    >
      <path d={d} />
    </svg>
  )
}

export const PlayIcon = () => <Icon d="M6 3.5v17l15-8.5z" />
export const PauseIcon = () => <Icon d="M5 4h5v16H5zM14 4h5v16h-5z" />
export const PreviousIcon = () => <Icon d="M4 5h2.5v14H4zM20 5v14L8 12z" />
export const NextIcon = () => <Icon d="M17.5 5H20v14h-2.5zM4 5v14l12-7z" />
export const ChevronUpIcon = () => <Icon d="M4 17h16L12 7z" />
export const ChevronDownIcon = () => <Icon d="M4 7h16l-8 10z" />
export const SearchIcon = () => <Icon stroke d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L21 21" />
export const CheckIcon = () => <Icon stroke d="M4 12.5l5.5 5.5L20 6.5" />
export const MailIcon = () => <Icon stroke d="M3 5.5h18v13H3zM3 6.5l9 7 9-7" />
