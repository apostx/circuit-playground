import type { ReactNode } from 'react'

const icon = (children: ReactNode) =>
  function Icon() {
    return (
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    )
  }

export const Undo = icon(<path d="M9 5L4 10l5 5M4 10h10a5.5 5.5 0 0 1 0 11h-3" />)
export const Redo = icon(<path d="M15 5l5 5-5 5M20 10H10a5.5 5.5 0 0 0 0 11h3" />)
export const Restart = icon(<path d="M4 12a8 8 0 1 0 2.5-5.8M4 3v5h5" />)
export const Rotate = icon(<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5" />)
export const Flip = icon(<path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />)
export const Trash = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />)
export const Scissors = icon(<><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.5 7.8L20 17M8.5 16.2L20 7" /></>)
export const Question = icon(<path d="M8 8.5a4 4 0 1 1 5.6 3.7c-1.1.5-1.6 1.2-1.6 2.3M12 19v.1" />)
export const Minus = icon(<path d="M5 12h14" />)
export const Plus = icon(<path d="M5 12h14M12 5v14" />)
export const Play = icon(<path d="M7 4.5v15l12-7.5z" fill="currentColor" />)
export const Pause = icon(<path d="M8 5v14M16 5v14" strokeWidth="4" />)
const CONE = <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
export const Speaker = icon(<>{CONE}<path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.5a7.8 7.8 0 0 1 0 11" /></>)
export const SpeakerOff = icon(<>{CONE}<path d="M16 9.5l5 5M21 9.5l-5 5" /></>)
export const Turtle = icon(<><path d="M4 15a6.5 6.5 0 0 1 13 0zM17 14.5c1-3.5 5-3.5 5-.9 0 1.6-2 2-5 1.4M6.5 15v3M14.5 15v3" /></>)
export const Next = icon(<path d="M4 12h15M13 6l6 6-6 6" />)
export const Close = icon(<path d="M6 6l12 12M18 6L6 18" />)
export const Check = icon(<path d="M4.5 12.5l5 5 10-11" strokeWidth="3.4" />)
export const Cross = icon(<path d="M7 7l10 10M17 7L7 17" strokeWidth="3.4" />)
export const Home = icon(<path d="M3.5 11.5L12 4l8.5 7.5M6 10v10h12V10M10 20v-5.5h4V20" />)
export const Install = icon(<path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4.5 16.5v2A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 2-2v-2" />)
export const Devices = icon(<><path d="M10.5 18.5h-5A2 2 0 0 1 3.5 16.5v-10a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V7" /><rect x="13.5" y="10" width="7.5" height="11" rx="1.8" /></>)
export const Wrench = icon(<path d="M20.4 7.4a5.4 5.4 0 0 1-7.3 5.1l-6.3 6.6a2.1 2.1 0 0 1-3-3l6.6-6.3a5.4 5.4 0 0 1 7.2-7L14.4 6l.7 2.9 2.9.7z" />)
export const Star = icon(<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />)
export const Puzzle = icon(<path d="M4 9.5h3.5a2.6 2.6 0 1 1 5 0H16V13a2.6 2.6 0 1 1 0 5v2.5H4z" />)
export const Send = icon(<path d="M21 3.5 3.5 10.5l6.5 3 3 6.5zM10 13.5l4-4" />)
export const Skip = icon(<path d="M6 5.5v13L16 12zM19 5.5v13" />)
export const Flask = icon(<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9" />)
export const Unscrew = icon(<path d="M9 15c0-2.5-3-3.5-3-7a6 6 0 0 1 12 0c0 3.5-3 4.5-3 7zM9 18h6M10 21h4" />)
export const Picture = icon(<path d="M9 16c0-3-3.5-3.8-3.5-8a6.5 6.5 0 0 1 13 0c0 4.2-3.5 5-3.5 8zM9.5 20h5" />)
export const Schematic = icon(<><circle cx="12" cy="12" r="6" /><path d="M1.5 12H6M18 12h4.5M7.8 7.8l8.4 8.4M7.8 16.2l8.4-8.4" /></>)
export const Bolt = icon(<path d="M13 2L5 13.5h6L10 22l9-12h-6.5z" fill="currentColor" />)
export const Blink = icon(<path d="M2 17V7h5v10h5V7h5v10h5" />)
export const Drop = icon(<path d="M12 3.5s6 6.3 6 10.7a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5zM8 14.5h8" />)
export const Gauge = icon(<path d="M3 17a9 9 0 0 1 18 0zM12 17l4-6" />)
export const Zoom = icon(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" /></>)
export const Xray = icon(<><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>)
export const Holes = icon(<><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M8 8.5v.01M12 8.5v.01M16 8.5v.01M8 15.5v.01M12 15.5v.01M16 15.5v.01" strokeWidth="3" /><path d="M3 12h18" strokeWidth="1.5" /></>)
export const Copper = icon(<><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9 9h3.5l3 3v1" strokeWidth="1.8" /><circle cx="7.5" cy="9" r="1.6" /><circle cx="15.5" cy="15" r="1.6" /></>)
export const ToCopper = icon(<><path d="M12.5 5H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6" /><path d="M18.5 2.5v6M15.5 5.5h6" /><path d="M9 11h2.5l3 3v.5" strokeWidth="1.8" /><circle cx="7.5" cy="11" r="1.6" /><circle cx="14.5" cy="16" r="1.6" /></>)
export const Voltage = icon(<path d="M5 4.5l7 14 7-14" strokeWidth="3" />)
export const LeanLeft = icon(<><path d="M3 20h18" /><path d="M6 15.5L12.5 4l6 3.5L12 19z" transform="rotate(-8 12 12)" /></>)
export const LeanRight = icon(<><path d="M3 20h18" /><path d="M18 15.5L11.5 4l-6 3.5L12 19z" transform="rotate(8 12 12)" /></>)
export const Frame = icon(<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />)
export const Tidy = icon(<><rect x="3.5" y="3.5" width="6" height="6" rx="1.5" /><rect x="14.5" y="14.5" width="6" height="6" rx="1.5" /><path d="M9.5 6.5h8v8M14.5 17.5h-8v-8" /></>)
export const Fork = icon(<><path d="M12 20.5v-5.5C12 11.5 6 11.5 6 6M12 15c0-3.5 6-3.5 6-9" /><path d="M3 8.5L6 5l3 3.5M15 8.5L18 5l3 3.5" /></>)
export const Phone = icon(<><rect x="7.5" y="3" width="9" height="16" rx="2" transform="rotate(18 12 11)" /><path d="M3.5 12a8.5 8.5 0 0 0 3 8M20.5 11a8.5 8.5 0 0 0-3-8" strokeWidth="1.8" /></>)
export const Award = icon(<><circle cx="12" cy="9" r="5.5" /><path d="M8.5 13.5L7 21.5l5-2.5 5 2.5-1.5-8" /></>)
export const Printer = icon(<><path d="M7 8.5V3.5h10v5M7 17H4.5A1.5 1.5 0 0 1 3 15.5V10a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 21 10v5.5a1.5 1.5 0 0 1-1.5 1.5H17" /><path d="M7 13.5h10v7H7z" /></>)
export const TopSide = icon(<><path d="M12 4l9 4.5-9 4.5-9-4.5z" fill="currentColor" /><path d="M3 15.5l9 4.5 9-4.5" /></>)
export const BottomSide = icon(<><path d="M12 4l9 4.5-3 1.5M12 4L3 8.5 6 10" /><path d="M12 11l9 4.5-9 4.5-9-4.5z" fill="currentColor" /></>)
export const Table = icon(<path d="M2.5 8h19M5 8v11M19 8v11M8.5 8V5h7v3" />)
export const Palette = icon(<path d="M12 3a9 9 0 0 0 0 18c1.6 0 2.2-1 1.9-2.1-.5-1.7.4-2.9 2.1-2.9h2a3 3 0 0 0 3-3C21 7.4 17 3 12 3zM7.5 11.5v.01M10.5 7.5v.01M15 7.7v.01M7.8 15.6v.01" />)
export const Share = icon(<><circle cx="6" cy="12" r="2.8" /><circle cx="17.5" cy="5.5" r="2.8" /><circle cx="17.5" cy="18.5" r="2.8" /><path d="M8.5 10.6l6.5-3.7M8.5 13.4l6.5 3.7" /></>)
export const Link = icon(<path d="M10 14a4.5 4.5 0 0 0 6.6.4l3-3a4.6 4.6 0 0 0-6.5-6.5l-1.4 1.4M14 10a4.5 4.5 0 0 0-6.6-.4l-3 3a4.6 4.6 0 0 0 6.5 6.5l1.4-1.4" />)
export const Camera = icon(<><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7H7l1.6-2.5h6.8L17 7h2.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /><circle cx="12" cy="12.7" r="3.6" /></>)
export const Album = icon(<><rect x="3.5" y="3.5" width="7" height="7" rx="1.8" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.8" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.8" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.8" /></>)
export const Ring = icon(<circle cx="12" cy="12" r="8" />)
export const BrokenRing = icon(<path d="M15 4.6A8 8 0 1 0 19.4 9M14.5 1.5l1.5 4M22 8.5l-4-.5" />)

export const Sun = icon(<><circle cx="12" cy="12" r="4.5" fill="currentColor" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>)
export const Snow = icon(<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" />)
export const Flame = icon(<path d="M12 2.5c1.2 4 6.5 6 6.5 11.5a6.5 6.5 0 0 1-13 0c0-2.8 1.8-4.2 2.3-6.5 1.3.6 1.9 1.5 2.1 2.6 1.6-2 1.4-4.9 2.1-7.6z" fill="currentColor" />)
export const Moon = icon(<path d="M14.5 3.5A8.8 8.8 0 1 0 20.5 14.5 7.2 7.2 0 0 1 14.5 3.5z" fill="currentColor" />)

export const Point = icon(<path d="M9 13V5.2a1.7 1.7 0 0 1 3.4 0V11c.3-1.4 3-1.4 3.2.3.5-1.2 3-1 3.1.6.6-.7 2.3-.4 2.3 1.1V16a6 6 0 0 1-6 6h-1.6a6 6 0 0 1-4.8-2.4l-4-5.4c-1-1.6 1-3.2 2.4-1.9z" strokeWidth="2" />)

export const Hand = () => (
  <path
    d="M-6 0C-6-6 3-6 3 0V13C3 9 11 9 11 14 11 11 18 11 18 16 18 13 25 14 25 19V30C25 40 19 46 9 46 0 46-4 42-9 34L-17 22C-20 17-14 13-10 17L-6 21Z"
    fill="#fff" stroke="#16263f" strokeWidth="3" strokeLinejoin="round"
  />
)
