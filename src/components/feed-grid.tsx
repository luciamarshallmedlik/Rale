import { StyleSheet, useWindowDimensions, View } from "react-native";

import { ListingTile } from "@/components/listing-grid";
import { PostCard } from "@/components/post-card";
import { WIDE_SCREEN } from "@/constants/theme";
import type { FeedItem } from "@/lib/feed";

type FeedGridProps = { items: FeedItem[]; savedIds: Set<string>; onToggleSave: (listingId: string) => void };

/** P7: posts and pieces in the prototype's masonry columns, two on phones and four on wide screens. */
export function FeedGrid({ items, savedIds, onToggleSave }: FeedGridProps) {
  const count = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 2;
  const columns = Array.from({ length: count }, (_, column) => items.filter((_, index) => index % count === column));

  return (
    <View style={styles.grid}>
      {columns.map((column, index) => (
        <View key={index} style={styles.column}>
          {column.map((item) =>
            item.type === "post" ? (
              <PostCard key={item.post.id} post={item.post} />
            ) : (
              <ListingTile
                key={item.listing.id}
                listing={item.listing}
                saved={savedIds.has(item.listing.id)}
                onToggleSave={() => onToggleSave(item.listing.id)}
              />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    gap: 10,
  },
  column: {
    flex: 1,
    gap: 18,
  },
});
