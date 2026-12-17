import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";

// With no uploads yet, New post sits this far down the screen, about the middle of the space under the tabs.
const MIDDLE_OF_EMPTY_SPACE = 0.16;

/** An olive plus with New post under it, on Inspiration's Your uploads and Wardrobe's Uploads. With no posts it sits in the middle of the empty space; with posts, above them. */
export function NewPostButton({ empty }: { empty: boolean }) {
  const { height } = useWindowDimensions();
  return (
    <View style={empty && { paddingTop: height * MIDDLE_OF_EMPTY_SPACE }}>
      <Pressable accessibilityRole="button" accessibilityLabel="New post" onPress={() => router.push("/new-post")} style={styles.newPost}>
        <View style={styles.plus}>
          <Icon name="plus" size={20} color={colors.ink} />
        </View>
        <Text style={styles.label}>New post</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  newPost: { alignSelf: "center", alignItems: "center", gap: 10, paddingVertical: 24 },
  plus: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.highlight },
  label: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
});
