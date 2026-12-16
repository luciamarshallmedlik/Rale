import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import { isBeingDrafted, requestAiDraft } from "@/lib/ai-drafts";
import { confirmDraft, deleteListing, type Draft, getDrafts, missingFields } from "@/lib/drafts";
import { formatPrice, photoUrl } from "@/lib/listings";
import { useSession } from "@/lib/session";

// How often the list refreshes while the AI is still filling in pieces.
const REFRESH_MS = 4000;

type DraftsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; drafts: Draft[] }
  | { status: "listed"; count: number; remaining: number };

/** S4: every draft in one place, to check, fix and list. Matches the prototype's "Check before listing" step. */
export default function Drafts() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const userId = session?.user.id;
  const columns = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 2;
  const [state, setState] = useState<DraftsState>({ status: "loading" });
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [listing, setListing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!userId) {
      return () => undefined;
    }
    let current = true;
    getDrafts(userId).then((result) => {
      if (!current) {
        return;
      }
      setState(result.ok ? { status: "loaded", drafts: result.value } : { status: "error", message: result.message });
      if (result.ok) {
        result.value.filter(isBeingDrafted).forEach((draft) => requestAiDraft(draft.id));
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  useFocusEffect(load);

  const drafts = state.status === "loaded" ? state.drafts : [];
  const anyBeingDrafted = drafts.some(isBeingDrafted);

  useEffect(() => {
    if (!anyBeingDrafted) {
      return;
    }
    let stopLoading: () => void = () => undefined;
    const timer = setInterval(() => {
      stopLoading();
      stopLoading = load();
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
      stopLoading();
    };
  }, [anyBeingDrafted, load]);
  const ready = drafts.filter((draft) => missingFields(draft).length === 0 && !draft.brand?.is_banned);

  async function remove(id: string) {
    setConfirmingDelete(null);
    setError(null);
    const result = await deleteListing(id);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setState({ status: "loaded", drafts: drafts.filter((draft) => draft.id !== id) });
  }

  async function listReady() {
    setListing(true);
    setError(null);
    let listed = 0;
    for (const draft of ready) {
      const result = await confirmDraft(draft.id);
      if (!result.ok) {
        setError(result.message);
        break;
      }
      listed += 1;
    }
    setListing(false);
    if (listed === ready.length) {
      setState({ status: "listed", count: listed, remaining: drafts.length - listed });
    } else if (userId) {
      const result = await getDrafts(userId);
      if (result.ok) {
        setState({ status: "loaded", drafts: result.value });
      }
    }
  }

  if (state.status === "listed") {
    return (
      <View style={[styles.screen, styles.done, { paddingTop: insets.top + 80 }]}>
        <View style={styles.doneIcon}>
          <Icon name="check" size={28} color={colors.ink} />
        </View>
        <Text accessibilityRole="header" style={styles.doneTitle}>
          {state.count === 1 ? "1 piece listed" : `${state.count} pieces listed`}
        </Text>
        <View style={styles.doneButtons}>
          <Pressable accessibilityRole="button" onPress={() => router.replace("/sell")} style={styles.darkPill}>
            <Text style={styles.darkPillText}>Back to Sell</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => (state.remaining > 0 ? load() : router.replace("/sell"))}
            style={styles.outlinePill}
          >
            <Text style={styles.outlineText}>{state.remaining > 0 ? "Check the rest" : "List more"}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Check before listing
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={() => router.replace("/sell")}
          style={styles.close}
        >
          <Icon name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" ? (
          <Text style={styles.count}>
            {drafts.length === 0
              ? "No drafts left to check"
              : drafts.length === 1
                ? "1 draft left to check"
                : `${drafts.length} drafts left to check`}
          </Text>
        ) : null}

        <View style={styles.grid}>
          {drafts.map((draft) => (
            <View key={draft.id} style={[styles.tile, { width: `${100 / columns}%` }]}>
              <View style={styles.photo}>
                {draft.front_photo_path ? (
                  <Image source={photoUrl(draft.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
                ) : null}
                {confirmingDelete === draft.id ? (
                  <View style={styles.deleteConfirm}>
                    <Text style={styles.deleteText}>Delete this draft?</Text>
                    <Pressable accessibilityRole="button" onPress={() => remove(draft.id)} style={styles.lightPill}>
                      <Text style={styles.lightPillText}>Delete</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(null)}>
                      <Text style={styles.keepText}>Keep it</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${draft.title || "draft"}`}
                    onPress={() => setConfirmingDelete(draft.id)}
                    style={styles.remove}
                  >
                    <Icon name="close" size={16} color={colors.ink} />
                  </Pressable>
                )}
              </View>
              <View style={styles.titleRow}>
                <Text style={[styles.tileTitle, !draft.title && styles.mutedText]} numberOfLines={2}>
                  {draft.title || "Add a title"}
                </Text>
                {draft.price_pence === null ? null : <Text style={styles.tileTitle}>{formatPrice(draft.price_pence)}</Text>}
              </View>
              <DraftStatus draft={draft} />
              <Pressable accessibilityRole="link" accessibilityLabel={`Edit ${draft.title || "draft"}`} onPress={() => router.push(`/edit-listing/${draft.id}`)}>
                <Text style={styles.edit}>Edit</Text>
              </Pressable>
            </View>
          ))}
        </View>

        <FormError message={error} />

        {drafts.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: ready.length === 0 || listing, busy: listing }}
            disabled={ready.length === 0 || listing}
            onPress={listReady}
            style={[styles.listButton, ready.length === 0 && styles.listButtonWaiting]}
          >
            {listing ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={styles.listText}>
                {ready.length === 0
                  ? "Fill in your drafts to list them"
                  : ready.length === 1
                    ? "List 1 ready piece"
                    : `List ${ready.length} ready pieces`}
              </Text>
            )}
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.replace("/sell")} style={[styles.darkPill, styles.alignStart]}>
            <Text style={styles.darkPillText}>Back to Sell</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function DraftStatus({ draft }: { draft: Draft }) {
  if (isBeingDrafted(draft)) {
    return (
      <View style={styles.drafting}>
        <ActivityIndicator size="small" color={colors.muted} />
        <Text style={styles.meta}>Filling in the details</Text>
      </View>
    );
  }
  if (draft.brand?.is_banned) {
    return <Text style={styles.problem}>Change the brand: RALE doesn&apos;t allow it</Text>;
  }
  const missing = missingFields(draft);
  if (missing.length > 0) {
    return (
      <View style={styles.missing}>
        <Text style={styles.addThis}>Add this</Text>
        <Text style={styles.meta}>{missing.join(", ")}</Text>
      </View>
    );
  }
  return (
    <Text style={styles.meta}>
      {[draft.size && `Size ${draft.size}`, draft.condition].filter(Boolean).join(" · ")}
    </Text>
  );
}

const styles = StyleSheet.create({
  drafting: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    width: "100%",
    maxWidth: 1080,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    lineHeight: 28,
    color: colors.ink,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  content: {
    width: "100%",
    maxWidth: 1080,
    alignSelf: "center",
    gap: 14,
    paddingHorizontal: 16,
  },
  count: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 12,
    marginHorizontal: -4,
  },
  tile: {
    paddingHorizontal: 4,
  },
  photo: {
    aspectRatio: 3 / 4,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  remove: {
    position: "absolute",
    right: 6,
    top: 6,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245, 242, 236, 0.95)",
  },
  deleteConfirm: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 12,
    backgroundColor: "rgba(21, 20, 19, 0.75)",
  },
  deleteText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
    textAlign: "center",
  },
  lightPill: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  lightPillText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  keepText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.background,
    textDecorationLine: "underline",
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 8,
  },
  tileTitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  mutedText: {
    flex: 1,
    color: colors.muted,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  missing: {
    alignItems: "flex-start",
    marginTop: 4,
  },
  addThis: {
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
    backgroundColor: colors.highlight,
  },
  problem: {
    marginTop: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.error,
  },
  edit: {
    marginTop: 6,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  listButton: {
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    paddingHorizontal: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  listButtonWaiting: {
    opacity: 0.4,
  },
  listText: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.background,
  },
  done: {
    alignItems: "center",
    gap: 20,
    paddingHorizontal: 16,
  },
  doneIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  doneTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 44,
    lineHeight: 46,
    color: colors.ink,
    textAlign: "center",
  },
  doneButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  darkPill: {
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  darkPillText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.background,
  },
  outlinePill: {
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  outlineText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  alignStart: {
    alignSelf: "flex-start",
  },
});
