import { Children, type ReactNode } from "react";
import { View } from "react-native";

/** Lays its children out in equal columns, as the prototype's photo grids do. */
export function Grid({ columns, gap, rowGap, children }: { columns: number; gap: number; rowGap: number; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap, marginHorizontal: -gap / 2 }}>
      {Children.map(children, (child) => (
        <View style={{ width: `${100 / columns}%`, paddingHorizontal: gap / 2 }}>{child}</View>
      ))}
    </View>
  );
}
