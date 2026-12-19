import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { PostCard } from "@/components/post-card";
import { colors, fonts, italicRoom } from "@/constants/theme";
import { type CreatorRail as Rail, railCards } from "@/lib/creator-rails";
import type { SharedPiece } from "@/lib/wardrobe";
import { creatorPath } from "@/lib/creator-link";

const CARD_HEIGHT = 187;

/** A creator on Inspiration: their name, which opens their page, over a row of their posts and shared pieces. */
export function CreatorRail({ rail }: { rail: Rail }) {
  const { creator } = rail;
  const openPage = () => router.push(creatorPath(creator));
  return (
    <View accessibilityLabel={creator.display_name} style={styles.section}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${creator.display_name}’s page`} onPress={openPage} style={styles.name}>
        <Avatar path={creator.avatar_path} name={creator.display_name} size={26} />
        <Text style={styles.nameText}>{creator.display_name}</Text>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {railCards(rail).map((card) =>
          card.type === "post" ? (
            <View key={card.post.id} style={styles.post}>
              <PostCard post={card.post} fill withAuthor={false} />
            </View>
          ) : (
            <PiecesCard key={card.pieces[0].id} pieces={card.pieces} name={creator.display_name} onPress={openPage} />
          ),
        )}
      </ScrollView>
    </View>
  );
}

function PiecesCard({ pieces, name, onPress }: { pieces: SharedPiece[]; name: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Pieces from ${name}’s wardrobe`} onPress={onPress} style={styles.pieces}>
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
    gap: 14,
  },
  post: {
    width: 140,
    height: CARD_HEIGHT,
    borderRadius: 12,
    overflow: "hidden",
  },
  pieces: {
    width: 147,
    height: CARD_HEIGHT,
    gap: 8,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  piecesRow: {
    flex: 1,
    flexDirection: "row",
    gap: 8,
  },
  piece: {
    flex: 1,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  photo: {
    flex: 1,
  },
});
