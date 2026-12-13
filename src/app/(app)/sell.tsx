import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { MyListings } from "@/components/my-listings";
import { MySales } from "@/components/my-sales";
import { PageHeader } from "@/components/page-header";
import { PayoutsCard } from "@/components/payouts-card";
import { TaxCard } from "@/components/tax-card";
import { WardrobeValueCard } from "@/components/wardrobe-value-card";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { requestCapturePermissions } from "@/lib/capture-permissions";
import { getDrafts } from "@/lib/drafts";
import { formatPrice, type ListingSummary } from "@/lib/listings";
import { getPayouts, type Payout, totalPence } from "@/lib/payouts";
import { getMyListings, getMyListingViews, getMySales, type MySale } from "@/lib/seller";
import { useSession } from "@/lib/session";
import { useCaptureUploads } from "@/lib/use-capture-uploads";

// Opens the Sell camera in the RALE app on a phone. Swap for the store links once RALE is in the app stores.
const OPEN_ON_PHONE_LINK = "rale://capture";

const STEPS = [
  "Hold up each piece to the camera, the front and then the back.",
  "Say its brand, size, condition, colour, fabric and price.",
  "Say “Next” or tap Next for the next piece, then check everything before it goes live.",
];

export default function Sell() {
  const { session, profile } = useSession();
  const uploads = useCaptureUploads(session?.user.id);
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [showPhoneCode, setShowPhoneCode] = useState(false);
  const [refused, setRefused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftCount, setDraftCount] = useState(0);
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [listingsError, setListingsError] = useState<string | null>(null);
  const [views, setViews] = useState<Map<string, number>>(new Map());
  const [sales, setSales] = useState<MySale[]>([]);
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const userId = session?.user.id;

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      getDrafts(userId).then((result) => {
        if (current && result.ok) {
          setDraftCount(result.value.length);
        }
      });
      // The counts, sales and payouts are extras: if one fails to load, the rest of the tab still works.
      getMyListingViews().then((result) => {
        if (current && result.ok) {
          setViews(result.value);
        }
      });
      getMySales(userId).then((result) => {
        if (current && result.ok) {
          setSales(result.value);
        }
      });
      getPayouts(userId).then((result) => {
        if (current && result.ok) {
          setPayouts(result.value);
        }
      });
      getMyListings(userId).then((result) => {
        if (!current) {
          return;
        }
        setListingsError(result.ok ? null : result.message);
        setListings(result.ok ? result.value : []);
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  async function startCapture() {
    if (profile && !profile.seller_kind) {
      router.push("/seller-kind");
      return;
    }
    if (Platform.OS === "web") {
      setShowPhoneCode(true);
      return;
    }
    setError(null);
    try {
      const allowed = await requestCapturePermissions();
      setRefused(!allowed);
      if (allowed) {
        router.push("/capture");
      }
    } catch (cause) {
      console.error("Asking for camera and microphone permission failed", cause);
      setError("We couldn't open the camera. Try again.");
    }
  }

  if (showPhoneCode) {
    return <OpenOnPhone isWide={isWide} onClose={() => setShowPhoneCode(false)} />;
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.content, isWide && styles.contentWide]}>
        <Text accessibilityRole="header" style={[styles.title, isWide && styles.titleWide]}>
          Sell
        </Text>
        {payouts && payouts.length > 0 ? (
          <Text style={styles.earnings}>
            You&apos;ve made <Text style={styles.earningsAmount}>{formatPrice(totalPence(payouts, "sent") + totalPence(payouts, "pending"))}</Text>
          </Text>
        ) : null}
        <View style={[styles.cards, isWide && styles.cardsWide]}>
          {draftCount > 0 ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${draftCount} drafts to check`}
              onPress={() => router.push("/drafts")}
              style={[styles.draftsCard, isWide && styles.cardWide]}
            >
              <View>
                <Text style={styles.cardLabel}>Drafts to check</Text>
                <Text style={[styles.draftsCount, isWide && styles.draftsCountWide]}>{draftCount}</Text>
              </View>
              <Text style={styles.cardLink}>Check them</Text>
            </Pressable>
          ) : null}
          {session ? <TaxCard style={isWide ? styles.cardWide : undefined} /> : null}
          {session ? <WardrobeValueCard style={isWide ? styles.cardWide : undefined} /> : null}
          {session && payouts ? <PayoutsCard sellerId={session.user.id} payouts={payouts} style={isWide ? styles.cardWide : undefined} /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sell in one upload"
            onPress={startCapture}
            style={[styles.uploadCard, isWide && styles.uploadCardWide, isWide && styles.cardWide]}
          >
            <View style={[styles.iconCircle, isWide && styles.iconCircleWide]}>
              <Icon name="video" size={26} color={colors.surface} />
            </View>
            <View style={styles.uploadText}>
              <Text style={[styles.uploadTitle, isWide && styles.uploadTitleWide]}>Sell in one upload</Text>
              <Text style={styles.uploadSubtitle}>Film your pieces, we list them</Text>
            </View>
          </Pressable>
        </View>
        <FormError message={error} />
        <FormError message={uploads.error} />
        {uploads.waiting > 0 && !uploads.error ? (
          <Text style={styles.text}>
            Uploading {uploads.waiting} {uploads.waiting === 1 ? "piece" : "pieces"} you filmed earlier.
          </Text>
        ) : null}

        {refused ? (
          <View style={styles.notice}>
            <Text style={styles.text}>
              RALE needs your camera, microphone and speech recognition to film your pieces. You can turn them on in
              your phone&apos;s settings.
            </Text>
            <Button label="Open settings" variant="secondary" onPress={() => Linking.openSettings()} />
          </View>
        ) : null}

        <FormError message={listingsError} />
        {listings.length > 0 ? <MyListings listings={listings} views={views} isWide={isWide} /> : null}
        {sales.length > 0 ? <MySales sales={sales} /> : null}
      </View>
    </ScrollView>
  );
}

/** On the web there's no camera capture, so the Sell button explains the steps and links to the phone app. */
function OpenOnPhone({ isWide, onClose }: { isWide: boolean; onClose: () => void }) {
  return (
    <ScrollView style={styles.screen}>
      <View style={[styles.content, styles.phoneContent, isWide && styles.contentWide]}>
        <View style={styles.phoneHeader}>
          <View style={styles.uploadText}>
            <Text accessibilityRole="header" style={[styles.phoneTitle, isWide && styles.phoneTitleWide]}>
              List it all at once
            </Text>
            <Text style={styles.muted}>Show us your pieces and say the details out loud. We fill in the listings.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
            <Icon name="close" size={20} color={colors.ink} />
          </Pressable>
        </View>

        <View style={[styles.phoneColumns, isWide && styles.phoneColumnsWide]}>
          <View style={[styles.stepsCard, isWide && styles.stepsCardWide]}>
            <View style={styles.stepsHeading}>
              <View style={styles.iconCircle}>
                <Icon name="video" size={24} color={colors.surface} />
              </View>
              <Text style={styles.stepsTitle}>Sell in one upload</Text>
            </View>
            {STEPS.map((step, index) => (
              <View key={step} style={styles.step}>
                <Text style={styles.stepNumber}>{index + 1}</Text>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.codeCard, isWide && styles.codeCardWide]}>
            <Text style={styles.codeTitle}>Do it on your phone</Text>
            <View style={styles.code}>
              <QRCode value={OPEN_ON_PHONE_LINK} size={160} color={colors.ink} backgroundColor={colors.surface} />
            </View>
            <Text style={styles.codeText}>Open the app on your phone to film your pieces.</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  earnings: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.muted,
  },
  earningsAmount: {
    fontFamily: fonts.serifItalic,
    fontSize: 40,
    color: colors.ink,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  contentWide: {
    width: "100%",
    maxWidth: 1180,
    alignSelf: "center",
    paddingHorizontal: 24,
  },
  title: {
    paddingBottom: 6,
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    lineHeight: 36,
    color: colors.ink,
  },
  titleWide: {
    fontSize: 53,
    lineHeight: 56,
    paddingTop: 24,
    paddingBottom: 10,
  },
  uploadCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor: colors.cobalt,
  },
  uploadCardWide: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 18,
    padding: 24,
  },
  cards: {
    gap: 10,
  },
  cardsWide: {
    flexDirection: "row",
    gap: 16,
  },
  cardWide: {
    flex: 1,
    maxWidth: 560,
  },
  draftsCard: {
    justifyContent: "space-between",
    gap: 18,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  cardLabel: {
    marginBottom: 10,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  draftsCount: {
    fontFamily: fonts.serifItalic,
    fontSize: 56,
    lineHeight: 56,
    color: colors.ink,
  },
  draftsCountWide: {
    fontSize: 84,
    lineHeight: 84,
  },
  cardLink: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  iconCircleWide: {
    width: 64,
    height: 64,
  },
  uploadText: {
    flex: 1,
    gap: 8,
  },
  uploadTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 26,
    lineHeight: 28,
    color: colors.surface,
  },
  uploadTitleWide: {
    fontSize: 48,
    lineHeight: 50,
  },
  uploadSubtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.surface,
    opacity: 0.85,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  notice: {
    gap: 12,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  phoneContent: {
    gap: 28,
    paddingTop: 40,
  },
  phoneHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 16,
  },
  phoneTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 44,
    lineHeight: 46,
    color: colors.ink,
  },
  phoneTitleWide: {
    fontSize: 68,
    lineHeight: 70,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  phoneColumns: {
    gap: 14,
  },
  phoneColumnsWide: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  stepsCard: {
    gap: 12,
    padding: 26,
    borderRadius: 20,
    backgroundColor: colors.cobalt,
  },
  stepsCardWide: {
    flex: 1,
  },
  stepsHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 8,
  },
  stepsTitle: {
    flex: 1,
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    lineHeight: 38,
    color: colors.surface,
  },
  step: {
    flexDirection: "row",
    gap: 12,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    overflow: "hidden",
    textAlign: "center",
    lineHeight: 24,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.surface,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  stepText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.surface,
  },
  codeCard: {
    alignItems: "center",
    gap: 16,
    padding: 28,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  codeCardWide: {
    width: 320,
  },
  codeTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 34,
    color: colors.ink,
    textAlign: "center",
  },
  code: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5DFD5",
  },
  codeText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
    textAlign: "center",
  },
});
