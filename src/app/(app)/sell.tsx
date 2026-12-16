import { router, useFocusEffect } from "expo-router";
import { Fragment, useCallback, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { InDemandNow } from "@/components/in-demand-now";
import { MyListings } from "@/components/my-listings";
import { MySales } from "@/components/my-sales";
import { PageHeader } from "@/components/page-header";
import { PayoutsCard } from "@/components/payouts-card";
import { TaxCard } from "@/components/tax-card";
import { WardrobeValueCard } from "@/components/wardrobe-value-card";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN, widePage } from "@/constants/theme";
import { requestCapturePermissions } from "@/lib/capture-permissions";
import { getDrafts } from "@/lib/drafts";
import type { ListingSummary } from "@/lib/listings";
import { getPayouts, type Payout } from "@/lib/payouts";
import { getInDemandNow, getMyListings, getMyListingViews, getMySales, type InDemand, type MySale } from "@/lib/seller";
import { useSession } from "@/lib/session";
import { useCaptureUploads } from "@/lib/use-capture-uploads";

// Opens the Sell camera in the RALE app on a phone. Swap for the store links once RALE is in the app stores.
const OPEN_ON_PHONE_LINK = "rale://capture";

type CaptureMode = "snaps" | "video";

const WAYS: { mode: CaptureMode; title: string; icon: "camera" | "video"; steps: string[] }[] = [
  {
    mode: "snaps",
    title: "Snaps",
    icon: "camera",
    steps: [
      "Take a photo of each piece, front then back, one after another.",
      "For each piece, say the details that are highlighted. They clear as you say them.",
      "Submit to move to the next piece, then check everything before it goes live.",
    ],
  },
  {
    mode: "video",
    title: "One video",
    icon: "video",
    steps: [
      "Hold up each piece to the camera, the front and then the back.",
      "Say its brand, size, condition, colour, fabric and price.",
      "Say “Next” or tap Next for the next piece, then check everything before it goes live.",
    ],
  },
];

export default function Sell() {
  const { session, profile } = useSession();
  const uploads = useCaptureUploads(session?.user.id);
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [choosing, setChoosing] = useState(false);
  const [refused, setRefused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftCount, setDraftCount] = useState(0);
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [listingsError, setListingsError] = useState<string | null>(null);
  const [views, setViews] = useState<Map<string, number>>(new Map());
  const [sales, setSales] = useState<MySale[]>([]);
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const [inDemand, setInDemand] = useState<InDemand[]>([]);
  const [inDemandError, setInDemandError] = useState<string | null>(null);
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
      getInDemandNow().then((result) => {
        if (current) {
          setInDemand(result.ok ? result.value : []);
          setInDemandError(result.ok ? null : result.message);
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

  function chooseWay() {
    if (profile && !profile.seller_kind) {
      router.push("/seller-kind");
      return;
    }
    setChoosing(true);
  }

  async function startCapture(mode: CaptureMode) {
    setError(null);
    try {
      const allowed = await requestCapturePermissions();
      setRefused(!allowed);
      if (allowed) {
        setChoosing(false);
        router.push(mode === "snaps" ? "/capture?mode=snaps" : "/capture");
      }
    } catch (cause) {
      console.error("Asking for camera and microphone permission failed", cause);
      setError("We couldn't open the camera. Try again.");
    }
  }

  if (choosing) {
    return (
      <ListItAllAtOnce isWide={isWide} onClose={() => setChoosing(false)} onStart={startCapture} refused={refused} error={error} />
    );
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.content, isWide && styles.contentWide]}>
        <Text accessibilityRole="header" style={[styles.title, isWide && styles.titleWide]}>
          Sell
        </Text>
        <View style={[styles.cards, isWide && styles.cardsWide]}>
          {session && payouts ? <PayoutsCard sellerId={session.user.id} payouts={payouts} style={isWide ? styles.earningsWide : undefined} /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sell in one upload"
            onPress={chooseWay}
            style={[styles.uploadCard, isWide && styles.uploadCardWide]}
          >
            <View style={[styles.iconCircle, isWide && styles.iconCircleWide]}>
              <Icon name="video" size={26} color={colors.surface} />
            </View>
            <View style={styles.uploadText}>
              <Text style={[styles.uploadTitle, isWide && styles.uploadTitleWide]}>Sell in one upload</Text>
              <Text style={styles.uploadSubtitle}>Film your pieces, we list them</Text>
            </View>
            {isWide ? (
              <View style={styles.uploadPill}>
                <Text style={styles.uploadPillText}>Upload video</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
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
        </View>
        <FormError message={error} />
        <FormError message={uploads.error} />
        {uploads.waiting > 0 && !uploads.error ? (
          <Text style={styles.text}>
            Uploading {uploads.waiting} {uploads.waiting === 1 ? "piece" : "pieces"} you filmed earlier.
          </Text>
        ) : null}

        <FormError message={listingsError} />
        <MyListings listings={listings} views={views} isWide={isWide} onListFirst={chooseWay} />
        {userId ? <WardrobeValueCard userId={userId} inDemand={inDemand.map((item) => item.category)} isWide={isWide} /> : null}
        <View style={[styles.lists, isWide && styles.listsWide]}>
          <View style={isWide && styles.listWide}>
            <MySales sales={sales} />
          </View>
          <View style={isWide && styles.listWide}>
            <InDemandNow items={inDemand} error={inDemandError} />
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

type ListItAllAtOnceProps = {
  isWide: boolean;
  onClose: () => void;
  onStart: (mode: CaptureMode) => void;
  refused: boolean;
  error: string | null;
};

/**
 * S1, as in the prototype: two ways to list, Snaps or one video. On a phone each starts the camera.
 * On the web there's no camera capture, so it links to the phone app instead.
 */
function ListItAllAtOnce({ isWide, onClose, onStart, refused, error }: ListItAllAtOnceProps) {
  const onPhone = Platform.OS !== "web";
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

        <Text style={styles.chooseLabel}>Choose one way</Text>
        <FormError message={error} />
        {refused ? (
          <View style={styles.notice}>
            <Text style={styles.text}>
              RALE needs your camera, microphone and speech recognition to film your pieces. You can turn them on in
              your phone&apos;s settings.
            </Text>
            <Button label="Open settings" variant="secondary" onPress={() => Linking.openSettings()} />
          </View>
        ) : null}
        <View style={[styles.phoneColumns, isWide && styles.phoneColumnsWide]}>
          {WAYS.map((way, index) => (
            <Fragment key={way.mode}>
              {index > 0 ? (
                <View style={styles.or}>
                  <Text style={styles.orText}>or</Text>
                </View>
              ) : null}
              <View style={[styles.stepsCard, way.mode === "snaps" && styles.snapsCard, isWide && styles.stepsCardWide]}>
                <View style={styles.stepsHeading}>
                  <View style={styles.iconCircle}>
                    <Icon name={way.icon} size={24} color={colors.surface} />
                  </View>
                  <Text style={styles.stepsTitle}>{way.title}</Text>
                </View>
                {way.steps.map((step, number) => (
                  <View key={step} style={styles.step}>
                    <Text style={styles.stepNumber}>{number + 1}</Text>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
                {onPhone ? (
                  <Pressable accessibilityRole="button" onPress={() => onStart(way.mode)} style={styles.startPill}>
                    <Text style={styles.startText}>{way.mode === "snaps" ? "Start with Snaps" : "Start one video"}</Text>
                  </Pressable>
                ) : null}
              </View>
            </Fragment>
          ))}

          {onPhone ? null : (
            <View style={[styles.codeCard, isWide && styles.codeCardWide]}>
              <Text style={styles.codeTitle}>Do it on your phone</Text>
              <View style={styles.code}>
                <QRCode value={OPEN_ON_PHONE_LINK} size={160} color={colors.ink} backgroundColor={colors.surface} />
              </View>
              <Text style={styles.codeText}>Open the app on your phone to film your pieces.</Text>
            </View>
          )}
        </View>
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
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  contentWide: {
    ...widePage,
    paddingTop: 32,
    paddingBottom: 96,
  },
  lists: {
    gap: 32,
    marginTop: 32,
  },
  listWide: {
    flex: 1,
  },
  listsWide: {
    flexDirection: "row",
    gap: 32,
    marginTop: 44,
  },
  title: {
    ...italicRoom,
    paddingBottom: 6,
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    lineHeight: 36,
    color: colors.ink,
  },
  titleWide: {
    fontSize: 44,
    lineHeight: 53,
    paddingBottom: 16,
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
    flex: 1,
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
  earningsWide: {
    flex: 1,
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
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 56,
    lineHeight: 64,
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
  uploadPill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  uploadPillText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  uploadText: {
    flex: 1,
    gap: 8,
  },
  uploadTitle: {
    ...italicRoom,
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
    ...italicRoom,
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
    alignItems: "stretch",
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
  snapsCard: {
    backgroundColor: colors.ink,
  },
  chooseLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.muted,
  },
  or: {
    width: 52,
    height: 52,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  orText: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    color: colors.ink,
  },
  startPill: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    marginTop: 8,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  startText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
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
    alignSelf: "flex-start",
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
