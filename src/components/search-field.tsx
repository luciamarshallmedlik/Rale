import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";

type Props = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A rounded search bar with a magnifying glass, as in the prototype. */
export function SearchField({ label, value, onChangeText, onSubmit, style }: Props) {
  return (
    <View style={[styles.search, style]}>
      <Icon name="search" size={18} color={colors.ink} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={colors.muted}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        maxLength={100}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    maxWidth: 560,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 46,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
});
