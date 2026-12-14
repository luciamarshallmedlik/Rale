import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";

/** A4: Settings → Payment methods. Payments go through Stripe at checkout, so RALE keeps no cards. */
export default function PaymentMethodsScreen() {
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Payment methods
        </Text>
        <Text style={styles.text}>
          You pay by card at checkout. Payments are handled by Stripe, so your card details go straight to them: RALE never
          sees or stores them.
        </Text>
        <Text style={styles.text}>Every order includes buyer protection, and the payment is only taken once the seller confirms your order.</Text>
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
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
});
