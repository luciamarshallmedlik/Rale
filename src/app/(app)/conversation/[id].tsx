import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { ConversationPanel } from "@/components/conversation-thread";
import { PageHeader } from "@/components/page-header";
import { colors } from "@/constants/theme";

/** M2: one conversation, on its own screen (phones, and links from notifications and orders). */
export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <ConversationPanel id={id} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
});
