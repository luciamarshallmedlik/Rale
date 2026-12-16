import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { WardrobePieceForm } from "@/components/wardrobe-piece-form";
import { colors, fonts, italicRoom } from "@/constants/theme";
import { requestWardrobeDraft } from "@/lib/ai-drafts";
import { type DraftOptions, getDraftOptions } from "@/lib/drafts";
import { useSession } from "@/lib/session";
import { getWardrobePieces, isBeingDrafted, type WardrobePiece } from "@/lib/wardrobe";

// How often the list refreshes while the AI is still filling in pieces.
const REFRESH_MS = 4000;

type State = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; drafts: WardrobePiece[]; options: DraftOptions };

/** W2: every filmed piece waiting to be checked. I confirm, change or delete each one before it joins my wardrobe. */
export default function WardrobeDrafts() {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ status: "loading" });
  const userId = useSession().session?.user.id;

  const load = useCallback(() => {
    if (!userId) {
      return () => undefined;
    }
    let current = true;
    Promise.all([getWardrobePieces(userId), getDraftOptions()]).then(([pieces, options]) => {
      if (!current) {
        return;
      }
      if (!pieces.ok || !options.ok) {
        setState({ status: "error", message: !pieces.ok ? pieces.message : !options.ok ? options.message : "" });
        return;
      }
      const drafts = pieces.value.filter((piece) => piece.status === "draft");
      drafts.filter(isBeingDrafted).forEach((piece) => requestWardrobeDraft(piece.id));
      setState({ status: "loaded", drafts, options: options.value });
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

  function done(id: string) {
    if (state.status === "loaded") {
      setState({ ...state, drafts: state.drafts.filter((piece) => piece.id !== id) });
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}>
      <Text style={styles.brand}>RALE</Text>
      <Text accessibilityRole="header" style={styles.title}>
        Check your pieces
      </Text>
      {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
      {state.status === "error" ? <FormError message={state.message} /> : null}
      {state.status === "loaded" ? (
        <>
          <Text style={styles.muted}>
            {drafts.length === 0
              ? "Nothing left to check. Your pieces are in your wardrobe."
              : drafts.length === 1
                ? "1 piece to check"
                : `${drafts.length} pieces to check`}
          </Text>
          {drafts.map((piece) => (
            <WardrobePieceForm key={`${piece.id}-${piece.aiStatus}`} piece={piece} options={state.options} onDone={() => done(piece.id)} />
          ))}
        </>
      ) : null}
      <Button label="Done" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/wardrobe"))} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" },
  brand: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 2, color: colors.ink },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 40, lineHeight: 42, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
});
