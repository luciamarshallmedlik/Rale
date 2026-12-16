import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { EXAMPLE_CONVERSATIONS } from "@/constants/examples";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";

/** M2: faded example conversations, as in the prototype's Inbox, until I have my own. */
export function ExampleConversations() {
  return (
    <View style={styles.box}>
      <ExampleTag inline />
      <View style={[styles.list, { opacity: EXAMPLE_OPACITY }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {EXAMPLE_CONVERSATIONS.map((example) => (
          <View key={example.name} style={[styles.row, example.unread && styles.rowUnread]}>
            <View>
              <Image source={example.avatar} style={styles.avatar} contentFit="cover" />
              <Image source={example.photo} style={styles.piece} contentFit="cover" />
            </View>
            <View style={styles.details}>
              <View style={styles.top}>
                <Text style={styles.name}>{example.name}</Text>
                <Text style={styles.time}>{example.time}</Text>
              </View>
              <Text style={styles.preview}>{example.preview}</Text>
            </View>
            {example.unread ? <View style={styles.dot} /> : null}
          </View>
        ))}
      </View>
      <Text style={styles.muted}>Your messages will appear here. Ask a seller about a piece from its page.</Text>
    </View>
  );
}

/** The prototype's open conversation, faded: an offer on one of my listings, waiting for my answer. */
export function ExampleThread() {
  const [leah] = EXAMPLE_CONVERSATIONS;
  return (
    <View style={styles.thread}>
      <ExampleTag inline />
      <View style={[styles.threadBody, { opacity: EXAMPLE_OPACITY }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.threadTop}>
          <Image source={leah.avatar} style={styles.threadAvatar} contentFit="cover" />
          <Text style={styles.name}>{leah.name}</Text>
        </View>
        <View style={styles.listing}>
          <Image source={leah.photo} style={styles.listingPhoto} contentFit="cover" />
          <View style={styles.details}>
            <Text style={styles.name}>Bow front top</Text>
            <Text style={styles.time}>Your listing · £40</Text>
          </View>
          <Text style={styles.view}>View</Text>
        </View>
        <Text style={styles.message}>Hi! Would you take £32 for the bow top?</Text>
        <View style={styles.offer}>
          <Text style={styles.time}>Leah offered</Text>
          <Text style={styles.amount}>£32</Text>
          <Text style={styles.pending}>Pending</Text>
          <View style={styles.offerActions}>
            <Text style={[styles.button, styles.buttonFilled]}>Accept</Text>
            <Text style={styles.button}>Counter</Text>
            <Text style={styles.decline}>Decline</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  list: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14 },
  rowUnread: { backgroundColor: colors.surface },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.placeholder },
  piece: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 24,
    height: 30,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.background,
  },
  details: { flex: 1, minWidth: 0 },
  top: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  name: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  time: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  preview: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.cobalt },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.muted },
  thread: { gap: 14 },
  threadBody: { gap: 16 },
  threadTop: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  threadAvatar: { width: 38, height: 38, borderRadius: 19 },
  listing: { flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: 12, backgroundColor: colors.background },
  listingPhoto: { width: 40, height: 50, borderRadius: 8 },
  view: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  message: { paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  offer: { alignSelf: "flex-start", gap: 8, width: 270, padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 16 },
  amount: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 34, lineHeight: 36, color: colors.ink },
  pending: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.chip,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  offerActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  button: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    overflow: "hidden",
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  buttonFilled: { backgroundColor: colors.ink, color: colors.background },
  decline: { marginLeft: 4, fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
});
