import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { PostCard } from "@/components/post-card";
import { colors, fonts, italicRoom } from "@/constants/theme";
import type { CreatorRail as Rail } from "@/lib/creator-rails";
import type { SharedPiece } from "@/lib/wardrobe";

// Two thirds of the prototype's 140 by 187 cards, narrower still on small phones so four always fit across.
const CARD_WIDTH = 93;
const CARD_RATIO = 187 / 140;
const GAP = 10;
const PAGE_PADDING = 32;

function cardSize(screenWidth: number) {
  const width = Math.min(CARD_WIDTH, Math.floor((screenWidth - PAGE_PADDING - 3 * GAP) / 4));
  return { width, height: Math.round(width * CARD_RATIO) };
}

/** A creator on Inspiration: their name, which opens their page, over a row of their posts and shared pieces. */
export function CreatorRail({ rail }: { rail: Rail }) {
  const { creator } = rail;
  const openPage = () => router.push(`/profile/${creator.username}`);
  const size = cardSize(useWindowDimensions().width);
  return (
    <View accessibilityLabel={creator.display_name} style={styles.section}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${creator.display_name}’s page`} onPress={openPage} style={styles.name}>
        <Avatar path={creator.avatar_path} name={creator.display_name} size={26} />
        <Text style={styles.nameText}>{creator.display_name}</Text>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {rail.cards.map((card) =>
          card.type === "post" ? (
            <View key={card.post.id} style={[styles.post, size]}>
              <PostCard post={card.post} fill withAuthor={false} />
            </View>
          ) : (
            <PiecesCard key={card.pieces[0].id} pieces={card.pieces} name={creator.display_name} onPress={openPage} size={size} />
          ),
        )}
      </ScrollView>
    </View>
  );
}

type PiecesCardProps = { pieces: SharedPiece[]; name: string; onPress: () => void; size: { width: number; height: number } };

function PiecesCard({ pieces, name, onPress, size }: PiecesCardProps) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Pieces from ${name}’s wardrobe`} onPress={onPress} style={[styles.pieces, size]}>
      {[0, 1].map((row) => (
        <View key={row} style={styles.piecesRow}>
          {[0, 1].map((column) => {
            const piece = pieces[row * 2 + column];
            return (
              <View key={column} style={styles.piece}>
                {piece?.photoUrl ? <Image source={piece.photoUrl} style={styles.photo} contentFit="cover" /> : null}
              </View>
            );
          })}
        </View>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  name: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
  },
  nameText: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  row: {
    gap: GAP,
  },
  post: {
    borderRadius: 10,
    overflow: "hidden",
  },
  pieces: {
    gap: 5,
    padding: 6,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  piecesRow: {
    flex: 1,
    flexDirection: "row",
    gap: 5,
  },
  piece: {
    flex: 1,
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  photo: {
    flex: 1,
  },
});
