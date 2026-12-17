import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { NewPostButton } from "@/components/new-post-button";
import { getMyPosts, type PostSummary } from "@/lib/posts";

const NO_SAVED = new Set<string>();

/** Wardrobe → Posts: New post, then everything I've posted. */
export function MyPosts({ userId }: { userId: string }) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getMyPosts(userId).then((result) => {
        if (current) {
          setError(result.ok ? null : result.message);
          setPosts(result.ok ? result.value : []);
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  return (
    <>
      <NewPostButton empty={posts?.length === 0} />
      <FormError message={error} />
      {posts && posts.length > 0 ? <FeedGrid items={posts.map((post) => ({ type: "post", post }))} savedIds={NO_SAVED} onToggleSave={() => undefined} /> : null}
    </>
  );
}
