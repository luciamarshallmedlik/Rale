import { StyleSheet, useWindowDimensions, View } from "react-native";

import { ListingTile } from "@/components/listing-grid";
import { PostCard } from "@/components/post-card";
import { WIDE_SCREEN } from "@/constants/theme";
import type { FeedItem } from "@/lib/feed";

type FeedGridProps = { items: FeedItem[]; savedIds: Set<string>; onToggleSave: (listingId: string) => void };

const isLongVideo = (item: FeedItem) => item.type === "post" && item.post.kind === "long_video";

/** The feed in order, as runs of long videos and runs of everything else. */
function runs(items: FeedItem[]): { long: boolean; items: FeedItem[] }[] {
  return items.reduce<{ long: boolean; items: FeedItem[] }[]>((all, item) => {
    const last = all[all.length - 1];
    if (last && last.long === isLongVideo(item)) {
      last.items.push(item);
    } else {
      all.push({ long: isLongVideo(item), items: [item] });
    }
    return all;
  }, []);
}

/**
 * P7: posts and pieces in the prototype's masonry columns, two on phones and four on wide screens.
 * Long videos are twice as wide, so on phones each one has the whole row.
 */
export function FeedGrid({ items, savedIds, onToggleSave }: FeedGridProps) {
  const count = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 2;
  const tile = (item: FeedItem) =>
    item.type === "post" ? (
      <PostCard key={item.post.id} post={item.post} />
    ) : (
      <ListingTile key={item.listing.id} listing={item.listing} saved={savedIds.has(item.listing.id)} onToggleSave={() => onToggleSave(item.listing.id)} />
    );

  return (
    <View style={styles.feed}>
      {runs(items).map((run, runIndex) =>
        run.long ? (
          <View key={runIndex} style={styles.longRow}>
            {run.items.map((item) => (
              <View key={item.type === "post" ? item.post.id : item.listing.id} testID={count === 2 ? "whole-row" : "half-row"} style={{ width: count === 2 ? "100%" : "49%" }}>
                {tile(item)}
              </View>
            ))}
          </View>
        ) : (
          <View key={runIndex} style={styles.grid}>
            {Array.from({ length: count }, (_, column) => (
              <View key={column} testID="column" style={styles.column}>
                {run.items.filter((_, index) => index % count === column).map(tile)}
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  feed: { gap: 18 },
  longRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 18 },
  grid: {
    flexDirection: "row",
    gap: 10,
  },
  column: {
    flex: 1,
    gap: 18,
  },
});
