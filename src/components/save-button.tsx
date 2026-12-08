import { Pressable, StyleSheet } from "react-native";

import { Icon } from "@/components/icon";
import { colors } from "@/constants/theme";

type SaveButtonProps = {
  title: string;
  saved: boolean;
  onPress: () => void;
};

/** The round bookmark button on a photo. */
export function SaveButton({ title, saved, onPress }: SaveButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? `Unsave ${title}` : `Save ${title}`}
      accessibilityState={{ selected: saved }}
      onPress={onPress}
      style={styles.button}
    >
      <Icon name="bookmark" size={16} color={colors.ink} filled={saved} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    top: 8,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245,242,236,0.94)",
  },
});
