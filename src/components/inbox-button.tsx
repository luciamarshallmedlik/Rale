import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts } from "@/constants/theme";
import { useUnreadCount } from "@/lib/notifications";

/** The inbox icon in the page header, with how many notifications are unread. */
export function InboxButton() {
  const count = useUnreadCount();
  const label = count ? `Inbox, ${count} unread` : "Inbox";

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push("/inbox")} style={styles.button}>
      <Icon name="inbox" size={22} color={colors.ink} />
      {count ? (
        <Text style={styles.badge} accessible={false}>
          {count > 99 ? "99+" : count}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    right: 2,
    top: 3,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: colors.highlight,
    textAlign: "center",
    lineHeight: 16,
    fontFamily: fonts.body,
    fontSize: 10,
    color: colors.ink,
  },
});
