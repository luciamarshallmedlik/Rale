import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/constants/colors";
import { avatarUrl } from "@/lib/profiles";

type AvatarProps = {
  path: string | null;
  name: string;
  size: number;
};

export function Avatar({ path, name, size }: AvatarProps) {
  const shape = { width: size, height: size, borderRadius: size / 2 };

  if (path) {
    return <Image accessibilityLabel={`${name}'s profile photo`} source={avatarUrl(path)} style={shape} />;
  }
  return (
    <View accessibilityLabel={`${name} has no profile photo`} style={[styles.placeholder, shape]}>
      <Text style={[styles.initial, { fontSize: size * 0.4 }]}>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.line,
  },
  initial: {
    color: colors.ink,
  },
});
