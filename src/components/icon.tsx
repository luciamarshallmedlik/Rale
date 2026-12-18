import type { ColorValue } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

// Line icons copied from the prototype (24 x 24 grid, 1.7 stroke).
const ICONS = {
  home: <Path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />,
  inbox: <Path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  inspiration: <Path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />,
  shop: (
    <>
      <Path d="M5 8h14l-1 13H6L5 8Z" />
      <Path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  wardrobe: (
    <>
      <Path d="M12 7a2 2 0 1 1 2-2" />
      <Path d="M12 7v1.5L3 15v2h18v-2l-9-6.5" />
    </>
  ),
  sell: (
    <>
      <Path d="M3 12V4h8l10 10-8 8z" />
      <Circle cx={7.5} cy={8.5} r={1.5} />
    </>
  ),
  settings: (
    <>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  video: (
    <>
      <Rect x={3} y={6} width={13} height={12} rx={2} />
      <Path d="M16 10l5-3v10l-5-3z" />
    </>
  ),
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  mic: (
    <>
      <Rect x={9} y={3} width={6} height={11} rx={3} />
      <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  lock: (
    <>
      <Rect x="5" y="11" width="14" height="10" rx="2" />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  heart: <Path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />,
  bookmark: <Path d="M6 3h12v18l-6-4-6 4z" />,
  play: <Path d="M8 5v14l11-7z" />,
  chevronDown: <Path d="M6 9l6 6 6-6" />,
  chevronUp: <Path d="M6 15l6-6 6 6" />,
  arrowLeft: <Path d="M19 12H5M11 6l-6 6 6 6" />,
  arrowRight: <Path d="M5 12h14M13 6l6 6-6 6" />,
  camera: (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <Circle cx={12} cy={13} r={3.5} />
    </>
  ),
  upload: (
    <>
      <Path d="M12 16V4M7 9l5-5 5 5" />
      <Path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </>
  ),
  article: (
    <>
      <Path d="M5 4h14v16H5z" />
      <Path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  outfit: (
    <>
      <Rect x={3} y={3} width={8} height={8} rx={2} />
      <Rect x={13} y={3} width={8} height={8} rx={2} />
      <Rect x={3} y={13} width={8} height={8} rx={2} />
      <Path d="M17 14v6M14 17h6" />
    </>
  ),
  hanger: <Path d="M12 7a2 2 0 1 1 2-2M12 7v2l9 6.5a1.2 1.2 0 0 1-.7 2.2H3.7a1.2 1.2 0 0 1-.7-2.2L12 9" />,
  truck: (
    <>
      <Path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
      <Circle cx={7} cy={17.5} r={1.6} />
      <Circle cx={17} cy={17.5} r={1.6} />
    </>
  ),
  sliders: (
    <>
      <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <Circle cx={16} cy={7} r={2} />
      <Circle cx={10} cy={17} r={2} />
    </>
  ),
  search: (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="m20 20-3.5-3.5" />
    </>
  ),
};

export type IconName = keyof typeof ICONS;

type IconProps = { name: IconName; size?: number; color: ColorValue; filled?: boolean };

export function Icon({ name, size = 24, color, filled = false }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : "none"} stroke={color} strokeWidth={1.7}>
      {ICONS[name]}
    </Svg>
  );
}
