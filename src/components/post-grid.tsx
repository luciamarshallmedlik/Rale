import { StyleSheet, useWindowDimensions, View } from "react-native";

import { PostCard } from "@/components/post-card";
import { WIDE_SCREEN } from "@/constants/theme";
import type { PostSummary } from "@/lib/posts";

/** Posts in columns, two on phones and four on wide screens, filled in turn so the columns stay even. */
export function PostGrid({ posts }: { posts: PostSummary[] }) {
  const count = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 2;
  const columns = Array.from({ length: count }, (_, column) => posts.filter((_, index) => index % count === column));

  return (
    <View style={styles.grid}>
      {columns.map((column, index) => (
        <View key={index} style={styles.column}>
          {column.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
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
