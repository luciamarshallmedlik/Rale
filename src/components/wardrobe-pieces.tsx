import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Chip } from "@/components/chip";
import { FilmWardrobe } from "@/components/film-wardrobe";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { useSession } from "@/lib/session";
import { deleteWardrobePiece, listPieceForSale, organisePiece, pieceDetails, type WardrobePiece } from "@/lib/wardrobe";

const ALL = "All";
const FAVOURITES = "★ Favourites";
const ARCHIVED = "Archived";
export const UNDO_SECONDS = 5;

type PendingDelete = { piece: WardrobePiece; timer: ReturnType<typeof setTimeout> };

/** W3: my saved pieces, sorted by category, favourites and archive, each with a menu, as in the prototype. */
export function WardrobePieces({ userId, pieces: loaded, onSaved }: { userId: string; pieces: WardrobePiece[]; onSaved: () => void }) {
  const { profile } = useSession();
  const [pieces, setPieces] = useState(loaded);
  const [filter, setFilter] = useState(ALL);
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
  const categories = [...new Set(saved.filter((piece) => !piece.archived).map((piece) => piece.category).filter((category) => category !== null))];
  const shown = saved.filter((piece) =>
    filter === ARCHIVED ? piece.archived : !piece.archived && (filter === ALL || (filter === FAVOURITES ? piece.isFavourite : piece.category === filter)),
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
      {toCheck > 0 ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/wardrobe-drafts")} style={styles.toCheck}>
          <Text style={styles.toCheckText}>{toCheck === 1 ? "1 piece to check" : `${toCheck} pieces to check`}</Text>
        </Pressable>
      ) : null}
      {saved.length > 0 ? (
        <View style={styles.chips}>
          {[ALL, FAVOURITES, ...categories, ARCHIVED].map((name) => (
            <Chip key={name} label={name} selected={filter === name} onPress={() => setFilter(name)} />
          ))}
        </View>
      ) : null}
      <FormError message={error} />
      {notice ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/drafts")} style={styles.toCheck}>
          <Text style={styles.toCheckText}>{notice}</Text>
        </Pressable>
      ) : null}
      {saved.length === 0 ? (
        <Text style={styles.empty}>Film your wardrobe and your pieces will appear here</Text>
      ) : shown.length === 0 ? (
        <Text style={styles.empty}>{filter === ARCHIVED ? "Nothing archived" : "No pieces here yet"}</Text>
      ) : (
        <View style={styles.grid}>
          {shown.map((piece) => (
            <View key={piece.id} style={[styles.piece, menuFor === piece.id && styles.raised]}>
              <View>
                {piece.frontPhotoUrl ? (
                  <Image source={{ uri: piece.frontPhotoUrl }} style={styles.photo} contentFit="cover" />
                ) : (
                  <View style={styles.photo} />
                )}
                {piece.isFavourite ? <Text style={styles.star}>★</Text> : null}
                {piece.isPublic ? <Text style={styles.badge}>Public</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`More for ${piece.category ?? "this piece"}`}
                  onPress={() => setMenuFor(menuFor === piece.id ? null : piece.id)}
                  style={styles.more}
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
                    <MenuItem label="Delete" onPress={() => remove(piece)} />
                  </View>
                ) : null}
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
          <Pressable accessibilityRole="button" onPress={undo}>
            <Text style={styles.toastUndo}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
      <FilmWardrobe label={saved.length === 0 ? "Film your wardrobe" : "Film more pieces"} />
      <Text style={styles.empty}>
        Pieces you&apos;ve saved to buy are in{" "}
        <Text accessibilityRole="link" onPress={onSaved} style={styles.link}>
          Saved
        </Text>
        .
      </Text>
    </View>
  );
}

function MenuItem({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuItem}>
      <Text style={styles.menuText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  toCheck: { padding: 14, borderRadius: radius.card, backgroundColor: colors.surface },
  toCheckText: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  link: { color: colors.ink, textDecorationLine: "underline" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  piece: { width: "31%", gap: 2 },
  raised: { zIndex: 2 },
  photo: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.photo, backgroundColor: colors.surface },
  star: { position: "absolute", left: 8, top: 6, fontSize: 16, color: colors.ink },
  badge: {
    position: "absolute",
    left: 6,
    bottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
    overflow: "hidden",
  },
  more: {
    position: "absolute",
    right: 6,
    top: 6,
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  moreText: { fontSize: 18, lineHeight: 18, color: colors.ink },
  menu: {
    position: "absolute",
    right: 6,
    top: 42,
    minWidth: 180,
    padding: 4,
    borderRadius: radius.small,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  menuItem: { minHeight: 38, justifyContent: "center", paddingHorizontal: 12 },
  menuText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  name: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  details: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  toastText: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
  toastUndo: { fontFamily: fonts.body, fontSize: 14, color: colors.background, textDecorationLine: "underline" },
});
