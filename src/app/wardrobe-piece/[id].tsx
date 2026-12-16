import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { FormError } from "@/components/form-error";
import { WardrobePieceForm } from "@/components/wardrobe-piece-form";
import { colors, fonts, italicRoom } from "@/constants/theme";
import { type DraftOptions, getDraftOptions } from "@/lib/drafts";
import { useSession } from "@/lib/session";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; piece: WardrobePiece; options: DraftOptions };

const GONE = "This piece isn't in your wardrobe any more.";

/** W3: change a saved piece's category, colours, pattern, fabric or brand. */
export default function EditWardrobePiece() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useSession().session?.user.id;
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!userId) {
      return;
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
      const piece = pieces.value.find((candidate) => candidate.id === id);
      setState(piece ? { status: "loaded", piece, options: options.value } : { status: "error", message: GONE });
    });
    return () => {
      current = false;
    };
  }, [id, userId]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40 }]}>
      <BackButton />
      <Text accessibilityRole="header" style={styles.title}>
        Edit details
      </Text>
      {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
      {state.status === "error" ? <FormError message={state.message} /> : null}
      {state.status === "loaded" ? (
        <WardrobePieceForm piece={state.piece} options={state.options} saveLabel="Save changes" onDone={() => router.back()} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 40, lineHeight: 42, color: colors.ink },
});
