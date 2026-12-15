import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { colors, fonts } from "@/constants/theme";

type ExampleNotification = { message: string; time: string; photo: number | { uri: string }; avatar: number | { uri: string } | null };

/** Faded example notifications, as in the prototype's Inbox, until a list has its own. */
export function ExampleNotifications({ examples, note }: { examples: ExampleNotification[]; note: string }) {
  return (
    <View style={styles.box}>
      <ExampleTag inline />
      <View style={{ opacity: EXAMPLE_OPACITY }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {examples.map((example) => (
          <View key={example.message} style={styles.row}>
            <View>
              <Image source={example.photo} style={styles.thumb} contentFit="cover" />
              {example.avatar ? <Image source={example.avatar} style={styles.avatar} contentFit="cover" /> : null}
            </View>
            <Text style={styles.message}>{example.message}</Text>
            <Text style={styles.time}>{example.time}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10 },
  thumb: { width: 44, height: 56, borderRadius: 8, backgroundColor: colors.placeholder },
  avatar: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.background,
  },
  message: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.ink },
  time: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  note: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.muted },
});
