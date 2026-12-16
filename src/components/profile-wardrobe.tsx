import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { PublicPieces } from "@/components/public-pieces";
import { PublishedRules } from "@/components/published-rules";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { getPublishedRules, type StyleRule } from "@/lib/rules";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

const PREVIEW_PIECES = 4;

type Loaded = { rules: StyleRule[]; pieces: WardrobePiece[] };

/** W3 and W6, as in the prototype: a card with the bio, the colour palette and public pieces. The arrow opens the rules and pieces in full. */
export function ProfileWardrobe({ ownerId, bio }: { ownerId: string; bio: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.all([getPublishedRules(ownerId), getWardrobePieces(ownerId)]).then(([rules, pieces]) => {
      if (!current) {
        return;
      }
      if (!rules.ok || !pieces.ok) {
        setError(!rules.ok ? rules.message : !pieces.ok ? pieces.message : null);
        return;
      }
      setLoaded({ rules: rules.value, pieces: pieces.value.filter((piece) => piece.isPublic && !piece.archived) });
    });
    return () => {
      current = false;
    };
  }, [ownerId]);

  if (error) {
    return <FormError message={error} />;
  }
  if (!loaded || (!bio && loaded.rules.length === 0 && loaded.pieces.length === 0)) {
    return null;
  }
  const palette = loaded.rules.flatMap((rule) => (rule.group === "Colours" && rule.swatch ? [rule.swatch] : []));
  const photos = loaded.pieces.flatMap((piece) => (piece.frontPhotoUrl ? [piece.frontPhotoUrl] : [])).slice(0, PREVIEW_PIECES);
  const hasMore = loaded.rules.length > 0 || loaded.pieces.length > 0;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Wardrobe
      </Text>
      <View style={styles.card}>
        <View style={styles.top}>
          {bio ? <Text style={styles.bio}>{bio}</Text> : <View style={styles.spacer} />}
          {hasMore ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? "Hide rules and pieces" : "Show rules and pieces"}
              onPress={() => setOpen(!open)}
              style={styles.arrow}
            >
              <Icon name={open ? "chevronUp" : "arrowRight"} size={16} color={colors.ink} />
            </Pressable>
          ) : null}
        </View>
        {palette.length > 0 || photos.length > 0 ? (
          <View style={styles.strip}>
            {palette.length > 0 ? (
              <View style={styles.palette}>
                {palette.map((swatch, index) => (
                  <View key={`${swatch}${index}`} style={[styles.swatch, { backgroundColor: swatch }]} />
                ))}
              </View>
            ) : null}
            {photos.map((uri) => (
              <Image key={uri} source={{ uri }} contentFit="cover" style={styles.photo} />
            ))}
          </View>
        ) : null}
        {open ? (
          <View style={styles.details}>
            {loaded.rules.length > 0 ? <PublishedRules rules={loaded.rules} /> : null}
            {loaded.pieces.length > 0 ? <PublicPieces pieces={loaded.pieces} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  heading: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    color: colors.ink,
  },
  card: {
    gap: 16,
    padding: 16,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bio: {
    flex: 1,
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
  },
  spacer: {
    flex: 1,
  },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  strip: {
    flexDirection: "row",
    gap: 8,
    height: 150,
  },
  palette: {
    flex: 2,
    flexDirection: "row",
    borderRadius: radius.photo,
    overflow: "hidden",
  },
  swatch: {
    flex: 1,
  },
  photo: {
    flex: 1,
    maxWidth: 120,
    borderRadius: radius.photo,
    backgroundColor: colors.placeholder,
  },
  details: {
    gap: 20,
  },
});
