import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { pieceDetails, type WardrobePiece } from "@/lib/wardrobe";

/** W3: the wardrobe pieces someone has made public, with what each one is. */
export function PublicPieces({ pieces }: { pieces: WardrobePiece[] }) {
  return (
    <View style={styles.box}>
      <Text style={styles.heading}>Wardrobe</Text>
      <View style={styles.grid}>
        {pieces.map((piece) => (
          <View key={piece.id} style={styles.piece}>
            {piece.frontPhotoUrl ? <Image source={{ uri: piece.frontPhotoUrl }} style={styles.photo} contentFit="cover" /> : <View style={styles.photo} />}
            <Text style={styles.name} numberOfLines={1}>
              {piece.category}
            </Text>
            <Text style={styles.details} numberOfLines={1}>
              {pieceDetails(piece)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  heading: { fontFamily: fonts.body, fontSize: 18, color: colors.ink },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  piece: { width: "31%", gap: 2 },
  photo: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.photo, backgroundColor: colors.surface },
  name: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  details: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
});
