import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FilmWardrobe } from "@/components/film-wardrobe";
import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { FormError } from "@/components/form-error";
import { PillTab } from "@/components/pill-tab";
import { EXAMPLE_PIECE_CATEGORIES, EXAMPLE_PIECE_COLOURS, EXAMPLE_WARDROBE } from "@/constants/examples";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { useSession } from "@/lib/session";
import { colourSwatch, deleteWardrobePiece, listPieceForSale, organisePiece, pieceDetails, type WardrobePiece } from "@/lib/wardrobe";

const ALL = "All";
const FAVOURITES = "★ Favourites";
const ARCHIVED = "Archived";
export const UNDO_SECONDS = 5;
const hidden = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" } as const;

type PendingDelete = { piece: WardrobePiece; timer: ReturnType<typeof setTimeout> };

type WardrobePiecesProps = { userId: string; pieces: WardrobePiece[]; onSaved: () => void; readOnly?: boolean };

/**
 * W3: my saved pieces, sorted by category, favourites and archive, each with a menu, as in the prototype.
 * With `readOnly`, someone else's public pieces, laid out the same way without the buttons that change them.
 */
export function WardrobePieces({ userId, pieces: loaded, onSaved, readOnly = false }: WardrobePiecesProps) {
  const { profile } = useSession();
  const [pieces, setPieces] = useState(loaded);
  const [filter, setFilter] = useState(ALL);
  const [colour, setColour] = useState<string | null>(null);
  const columns = useWindowDimensions().width >= WIDE_SCREEN ? 6 : 2;
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<WardrobePiece | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<PendingDelete | null>(null);

  // A reload keeps hiding a piece whose delete is waiting for Undo.
  useEffect(() => setPieces(loaded.filter((piece) => piece.id !== pending.current?.piece.id)), [loaded]);

  // Leaving the page finishes a delete that's waiting for Undo.
  useEffect(
    () => () => {
      if (pending.current) {
        clearTimeout(pending.current.timer);
        deleteWardrobePiece(pending.current.piece);
      }
    },
    [],
  );

  const saved = pieces.filter((piece) => piece.status === "saved");
  const toCheck = pieces.length - saved.length;
  const isEmpty = saved.length === 0;
  const showExamples = isEmpty && !readOnly;
  const categories = showExamples
    ? EXAMPLE_PIECE_CATEGORIES
    : [...new Set(saved.filter((piece) => !piece.archived).map((piece) => piece.category).filter((category) => category !== null))];
  const colours = [...new Set(saved.filter((piece) => !piece.archived).flatMap((piece) => piece.colours))].filter((name) => colourSwatch(name));
  const shown = saved.filter(
    (piece) =>
      (filter === ARCHIVED ? piece.archived : !piece.archived && (filter === ALL || (filter === FAVOURITES ? piece.isFavourite : piece.category === filter))) &&
      (colour === null || piece.colours.includes(colour)),
  );

  function replace(id: string, fields: Partial<WardrobePiece>) {
    setPieces((current) => current.map((piece) => (piece.id === id ? { ...piece, ...fields } : piece)));
  }

  async function organise(piece: WardrobePiece, change: Parameters<typeof organisePiece>[1], fields: Partial<WardrobePiece>) {
    setMenuFor(null);
    setError(null);
    const result = await organisePiece(piece.id, change);
    if (!result.ok) {
      return setError(result.message);
    }
    replace(piece.id, fields);
  }

  async function finishDelete(piece: WardrobePiece) {
    pending.current = null;
    setDeleted(null);
    const result = await deleteWardrobePiece(piece);
    if (!result.ok) {
      setError(result.message);
      setPieces((current) => [...current, piece]);
    }
  }

  function remove(piece: WardrobePiece) {
    setMenuFor(null);
    if (pending.current) {
      clearTimeout(pending.current.timer);
      finishDelete(pending.current.piece);
    }
    setPieces((current) => current.filter((candidate) => candidate.id !== piece.id));
    setDeleted(piece);
    pending.current = { piece, timer: setTimeout(() => finishDelete(piece), UNDO_SECONDS * 1000) };
  }

  function undo() {
    if (pending.current) {
      clearTimeout(pending.current.timer);
      const piece = pending.current.piece;
      pending.current = null;
      setPieces((current) => [...current, piece]);
    }
    setDeleted(null);
  }

  async function sell(piece: WardrobePiece) {
    setMenuFor(null);
    if (profile && !profile.seller_kind) {
      router.push("/seller-kind");
      return;
    }
    setError(null);
    setNotice(null);
    const result = await listPieceForSale(userId, piece);
    if (!result.ok) {
      return setError(result.message);
    }
    setNotice("Added to your drafts. Check it before it goes live.");
  }

  return (
    <View style={styles.box}>
      {toCheck > 0 && !readOnly ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/wardrobe-drafts")} style={styles.toCheck}>
          <Text style={styles.toCheckText}>{toCheck === 1 ? "1 piece to check" : `${toCheck} pieces to check`}</Text>
        </Pressable>
      ) : null}
      {readOnly && isEmpty ? null : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {(readOnly ? [ALL, ...categories] : [ALL, FAVOURITES, ...categories, ARCHIVED]).map((name) => (
          <PillTab key={name} label={name} small filter selected={filter === name} onPress={() => setFilter(name)} />
        ))}
      </ScrollView>
      )}
      {showExamples ? (
        <View style={[styles.dots, styles.exampleDots, { opacity: EXAMPLE_OPACITY }]} {...hidden}>
          {EXAMPLE_PIECE_COLOURS.map((swatch) => (
            <View key={swatch} style={[styles.dot, { backgroundColor: swatch }]} />
          ))}
        </View>
      ) : null}
      {colours.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dots}>
          {colours.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityState={{ selected: colour === name }}
              onPress={() => setColour(colour === name ? null : name)}
              style={[styles.dot, { backgroundColor: colourSwatch(name) }, colour === name && styles.dotChosen]}
            />
          ))}
        </ScrollView>
      ) : null}
      <FormError message={error} />
      {notice ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/drafts")} style={styles.toCheck}>
          <Text style={styles.toCheckText}>{notice}</Text>
        </Pressable>
      ) : null}
      {isEmpty && readOnly ? (
        <Text style={styles.empty}>No public pieces yet</Text>
      ) : isEmpty ? (
        <>
          <ExampleTag inline />
          <View style={styles.grid} {...hidden}>
            {EXAMPLE_WARDROBE.map((example) => (
              <View key={example.title} style={[styles.piece, { width: `${100 / columns}%`, opacity: EXAMPLE_OPACITY }]}>
                <View>
                  <Image source={example.photo} style={styles.photo} contentFit="cover" />
                  <View style={[styles.round, styles.favourite]}>
                    <Text style={styles.star}>☆</Text>
                  </View>
                  <View style={[styles.round, styles.more]}>
                    <Text style={styles.moreText}>…</Text>
                  </View>
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {example.title}
                </Text>
                <Text style={styles.details} numberOfLines={1}>
                  {example.details}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : shown.length === 0 ? (
        <Text style={styles.empty}>{filter === ARCHIVED ? "Nothing archived" : "No pieces here yet"}</Text>
      ) : (
        <View style={styles.grid}>
          {shown.map((piece) => (
            <View key={piece.id} style={[styles.piece, { width: `${100 / columns}%` }, menuFor === piece.id && styles.raised]}>
              <View>
                {piece.frontPhotoUrl ? (
                  <Image source={{ uri: piece.frontPhotoUrl }} style={styles.photo} contentFit="cover" />
                ) : (
                  <View style={styles.photo} />
                )}
                {readOnly ? null : (
                <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${piece.isFavourite ? "Remove from favourites" : "Favourite"} ${piece.category ?? "this piece"}`}
                  onPress={() => organise(piece, { favourite: !piece.isFavourite }, { isFavourite: !piece.isFavourite })}
                  style={[styles.round, styles.favourite]}
                >
                  <Text style={styles.star}>{piece.isFavourite ? "★" : "☆"}</Text>
                </Pressable>
                {piece.isPublic ? null : <Text style={styles.badge}>Private</Text>}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`More for ${piece.category ?? "this piece"}`}
                  onPress={() => setMenuFor(menuFor === piece.id ? null : piece.id)}
                  style={[styles.round, styles.more]}
                >
                  <Text style={styles.moreText}>…</Text>
                </Pressable>
                {menuFor === piece.id ? (
                  <View style={styles.menu}>
                    <MenuItem
                      label={piece.isFavourite ? "Remove from favourites" : "Favourite"}
                      onPress={() => organise(piece, { favourite: !piece.isFavourite }, { isFavourite: !piece.isFavourite })}
                    />
                    <MenuItem
                      label={piece.isPublic ? "Make private" : "Make public"}
                      onPress={() => organise(piece, { public: !piece.isPublic }, { isPublic: !piece.isPublic })}
                    />
                    <MenuItem label="Edit details" onPress={() => router.push(`/wardrobe-piece/${piece.id}`)} />
                    {piece.status === "saved" && !piece.archived ? (
                      <MenuItem label="Create an outfit" onPress={() => router.push({ pathname: "/create-outfit", params: { piece: piece.id } })} />
                    ) : null}
                    <MenuItem label="List for sale" onPress={() => sell(piece)} />
                    <MenuItem
                      label={piece.archived ? "Unarchive" : "Archive"}
                      onPress={() => organise(piece, { archived: !piece.archived }, { archived: !piece.archived })}
                    />
                    <MenuItem label="Delete" danger onPress={() => remove(piece)} />
                  </View>
                ) : null}
                </>
                )}
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {piece.category}
              </Text>
              <Text style={styles.details} numberOfLines={1}>
                {pieceDetails(piece)}
              </Text>
            </View>
          ))}
        </View>
      )}
      {deleted ? (
        <View accessibilityRole="alert" style={styles.toast}>
          <Text style={styles.toastText}>Piece deleted</Text>
          <Pressable accessibilityRole="button" onPress={undo} style={styles.toastUndo}>
            <Text style={styles.toastUndoLabel}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
      {readOnly ? null : (
        <>
          <FilmWardrobe label={saved.length === 0 ? "Film your wardrobe" : "Film more pieces"} />
          <Text style={styles.empty}>
            Pieces you&apos;ve saved to buy are in{" "}
            <Text accessibilityRole="link" onPress={onSaved} style={styles.link}>
              Saved
            </Text>
            .
          </Text>
        </>
      )}
    </View>
  );
}

function MenuItem({ label, onPress, danger = false }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuItem}>
      <Text style={[styles.menuText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  toCheck: { padding: 14, borderRadius: radius.card, backgroundColor: colors.surface },
  toCheckText: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  chips: { gap: 6 },
  dots: { alignItems: "center", gap: 10, paddingVertical: 4, paddingHorizontal: 2 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  dotChosen: { borderWidth: 2, borderColor: colors.ink },
  exampleDots: { flexDirection: "row" },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  link: { color: colors.ink, textDecorationLine: "underline" },
  // The prototype's grid: 8 between columns, 16 between rows.
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4, marginTop: 2 },
  piece: { paddingHorizontal: 4, marginBottom: 16 },
  raised: { zIndex: 2 },
  photo: { width: "100%", aspectRatio: 3 / 4, borderRadius: 12, backgroundColor: colors.placeholder },
  round: {
    position: "absolute",
    top: 6,
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245,242,236,0.92)",
  },
  favourite: { left: 6 },
  star: { fontSize: 16, lineHeight: 18, color: colors.ink },
  badge: {
    position: "absolute",
    left: 6,
    bottom: 6,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.background,
    overflow: "hidden",
  },
  more: { right: 6 },
  moreText: { fontSize: 18, lineHeight: 18, color: colors.ink },
  menu: {
    position: "absolute",
    right: 6,
    top: 42,
    minWidth: 180,
    padding: 4,
    borderRadius: 12,
    backgroundColor: colors.surface,
    boxShadow: "0 6px 20px rgba(21,20,19,0.18)",
  },
  menuItem: { minHeight: 38, justifyContent: "center", paddingHorizontal: 12 },
  menuText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  danger: { color: colors.error },
  name: { marginTop: 8, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  details: { marginTop: 2, fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 12,
    paddingVertical: 6,
    paddingLeft: 18,
    paddingRight: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  toastText: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
  toastUndo: { minHeight: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.highlight },
  toastUndoLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
});
