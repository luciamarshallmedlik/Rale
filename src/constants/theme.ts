// The prototype's design tokens, with the brand palette (cream, black, white, cobalt, olive). Every screen takes its colours, fonts and corner sizes from here.

export const colors = {
  background: "#F4F0EA",
  ink: "#000000",
  muted: "#6B665F",
  navInactive: "#6A655E",
  line: "#DDD7CD",
  chipLine: "#CFC8BD",
  toolLine: "#E4DED4",
  divider: "#EEE9E1",
  surface: "#FFFFFF",
  placeholder: "#ECE7DF",
  selected: "#E9E3D8",
  chip: "#E9E4DB",
  highlight: "#BFC26B",
  sage: "#D5DBCB",
  lilac: "#DCD7EA",
  photoPill: "rgba(245,242,236,0.92)",
  cobalt: "#0E39CF",
  error: "#B3261E",
} as const;

// Custom fonts carry their weight in the family name, so never set fontWeight alongside these.
export const fonts = {
  body: "ClashDisplay-Medium",
  sans: "TenorSans_400Regular",
  serifItalic: "InstrumentSerif_400Regular_Italic",
} as const;

export const radius = {
  small: 8,
  photo: 10,
  input: 12,
  card: 16,
  pill: 999,
} as const;

// Screens wider than this get the sidebar instead of the bottom tab bar.
export const WIDE_SCREEN = 768;
// As in the prototype, main pages on wide screens are a centred column at most 1360 wide, 24 in from each side.
export const WIDE_PAGE_MARGIN = 24;
export const WIDE_PAGE_MAX_WIDTH = 1360;
export const widePage = { width: "100%", maxWidth: WIDE_PAGE_MAX_WIDTH, alignSelf: "center", paddingHorizontal: WIDE_PAGE_MARGIN } as const;

/**
 * Room for the slanted serif to lean past its edges. On iPhones text is cut off at its own box, which
 * clipped the first letter of headings like "All". The padding widens the box; the negative margin keeps it in place.
 */
export const italicRoom = { paddingHorizontal: 6, marginHorizontal: -6 } as const;
