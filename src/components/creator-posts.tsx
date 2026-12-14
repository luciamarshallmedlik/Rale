import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { colors, fonts } from "@/constants/theme";
import { getPostsBy, type PostSummary } from "@/lib/posts";

const NO_SAVED = new Set<string>();

/** P9: a creator's guides, then the rest of their posts, as on Hattie Blake's page in the prototype. */
export function CreatorPosts({ authorId, isOwn }: { authorId: string; isOwn: boolean }) {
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
  const guides = posts.filter((post) => post.kind === "guide");
  const others = posts.filter((post) => post.kind !== "guide");

  return (
    <View style={styles.section}>
      {guides.length > 0 ? (
        <>
          <Text style={styles.heading}>Guides</Text>
          <FeedGrid items={guides.map((post) => ({ type: "post", post }))} savedIds={NO_SAVED} onToggleSave={() => undefined} />
        </>
      ) : null}
      <Text style={styles.heading}>Inspiration</Text>
      {others.length > 0 ? (
        <FeedGrid items={others.map((post) => ({ type: "post", post }))} savedIds={NO_SAVED} onToggleSave={() => undefined} />
      ) : (
        <Text style={styles.empty}>{isOwn ? "Your posts will appear here." : "No posts yet."}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    alignSelf: "stretch",
    gap: 12,
    marginTop: 12,
  },
  heading: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    color: colors.ink,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
});
