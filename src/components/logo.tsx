import { View } from "react-native";
import Svg, { G, Path } from "react-native-svg";

import { colors } from "@/constants/theme";

// The RALE wordmark from the brand files, with the empty space around the letters trimmed off.
const VIEW_BOX = { x: 150, y: 150, width: 3404, height: 712 };

const LETTERS = [
  { x: 0, d: "M120 700V0H211V309H255Q283 309 301.5 304.0Q320 299 335.0 287.0Q350 275 363.0 256.0Q376 237 394 209L473 92Q488 69 502.5 50.0Q517 31 534.0 17.5Q551 4 572.5 -4.0Q594 -12 624 -12Q646 -12 660.0 -10.0Q674 -8 688 0V37Q683 36 678.0 35.5Q673 35 668 35Q647 35 631.0 41.0Q615 47 601.0 58.5Q587 70 574.0 86.5Q561 103 547 124Q505 185 482.0 221.5Q459 258 445.5 278.0Q432 298 423.5 307.0Q415 316 403 322L393 327V331Q441 334 475.5 352.0Q510 370 532.0 397.0Q554 424 564.0 455.5Q574 487 574 517Q574 544 563.5 576.0Q553 608 527.5 635.5Q502 663 458.0 681.5Q414 700 347 700ZM211 656H312Q350 656 380.5 645.0Q411 634 433.0 614.5Q455 595 466.5 568.0Q478 541 478 509Q478 482 467.5 454.5Q457 427 436.0 404.5Q415 382 384.5 368.0Q354 354 314 354H211Z" },
  { x: 1018, d: "M509 206 605 0H702L376 700H326L30 0H76L164 206ZM488 251H183L327 588H331Z" },
  { x: 2050, d: "M120 0V700H211V55H572V0Z" },
  { x: 2952, d: "M120 700V0H572V55H211V348H521V394H211V645H572V700Z" },
];

/** `size` is the height of the letters in points. */
export function Logo({ size }: { size: number }) {
  const width = (size * VIEW_BOX.width) / VIEW_BOX.height;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="RALE" style={{ width, height: size }}>
      <Svg
        width={width}
        height={size}
        viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.width} ${VIEW_BOX.height}`}
      >
        <G fill={colors.ink} transform="translate(30 850) scale(1 -1)">
          {LETTERS.map((letter) => (
            <Path key={letter.x} transform={`translate(${letter.x} 0)`} d={letter.d} />
          ))}
        </G>
      </Svg>
    </View>
  );
}
