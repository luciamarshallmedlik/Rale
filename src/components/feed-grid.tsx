import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import { ListingTile } from "@/components/listing-grid";
import { PostCard } from "@/components/post-card";
import { WIDE_SCREEN } from "@/constants/theme";
import type { FeedItem } from "@/lib/feed";
import { feedItemId, layoutFeed } from "@/lib/feed-layout";

const GAP = 10;
const ROW_GAP = 18;

type FeedGridProps = { items: FeedItem[]; savedIds: Set<string>; onToggleSave: (listingId: string) => void };

/**
 * P7: posts and pieces in the prototype's masonry columns, two on phones and four on wide screens, with videos in full rows.
 * Each card's height is measured once it has drawn, so the columns can be kept level above each row.
 */
export function FeedGrid({ items, savedIds, onToggleSave }: FeedGridProps) {
  const count = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 2;
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState(() => new Map<string, number>());
  const columnWidth = (width - GAP * (count - 1)) / count;

  function measure(id: string, height: number) {
    setHeights((current) => (current.get(id) === height ? current : new Map(current).set(id, height)));
  }

  const tile = (item: FeedItem, fill: boolean) =>
    item.type === "post" ? (
      <PostCard post={item.post} fill={fill} />
    ) : (
      <ListingTile listing={item.listing} saved={savedIds.has(item.listing.id)} onToggleSave={() => onToggleSave(item.listing.id)} fill={fill} />
    );

  return (
    <View style={styles.feed} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {layoutFeed(items, count, heights, columnWidth).map((block, index) =>
        block.kind === "row" ? (
          <View key={index} style={styles.row}>
            {block.items.map((item) => (
              <View key={feedItemId(item)} testID={count === 2 ? "whole-row" : "half-row"} style={{ width: count === 2 ? "100%" : "49%" }}>
                {tile(item, false)}
              </View>
            ))}
          </View>
        ) : (
          <View key={index} style={styles.grid}>
            {block.columns.map((column, columnIndex) => (
              <View key={columnIndex} testID="column" style={styles.column}>
                {column.map((item, index) => {
                  const id = feedItemId(item);
                  const natural = heights.get(id);
                  const stretch = index === column.length - 1 && natural !== undefined ? (block.stretch[columnIndex] ?? 0) : 0;
                  // A stretched card has its measured height plus the gap to close; the others are measured as they draw.
                  return stretch > 0 && natural !== undefined ? (
                    <View key={id} style={{ height: natural - ROW_GAP + stretch }}>
                      {tile(item, true)}
                    </View>
                  ) : (
                    <View key={id} onLayout={(event) => measure(id, event.nativeEvent.layout.height + ROW_GAP)}>
                      {tile(item, false)}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  feed: { gap: ROW_GAP },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: ROW_GAP },
  grid: { flexDirection: "row", gap: GAP },
  column: { flex: 1, gap: ROW_GAP },
});
