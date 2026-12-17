import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { colors, fonts } from "@/constants/theme";
import { getPostsBy, type PostSummary } from "@/lib/posts";

const NO_SAVED = new Set<string>();

/** P9: the Posts tab on a creator's page: their posts with their guides first, as on Hattie Blake's page in the prototype. */
export function CreatorPosts({ authorId }: { authorId: string }) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getPostsBy(authorId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setPosts(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [authorId]);

  if (error) {
    return <FormError message={error} />;
  }
  if (!posts) {
    return null;
  }
  const ordered = [...posts.filter((post) => post.kind === "guide"), ...posts.filter((post) => post.kind !== "guide")];

  return (
    <View style={styles.section}>
      {ordered.length > 0 ? (
        <FeedGrid items={ordered.map((post) => ({ type: "post", post }))} savedIds={NO_SAVED} onToggleSave={() => undefined} />
      ) : (
        <Text style={styles.empty}>No posts yet</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    alignSelf: "stretch",
    gap: 12,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
});
