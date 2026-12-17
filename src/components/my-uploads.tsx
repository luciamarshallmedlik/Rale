import { useEffect, useState } from "react";

import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { NewPostButton } from "@/components/new-post-button";
import { getPostsBy, type PostSummary } from "@/lib/posts";

const NO_SAVED = new Set<string>();

/** Wardrobe → Uploads, the same as Inspiration's Your uploads: New post, then my posts. */
export function MyUploads({ userId }: { userId: string }) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getPostsBy(userId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setPosts(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  return (
    <>
      <NewPostButton empty={posts?.length === 0} />
      <FormError message={error} />
      {posts && posts.length > 0 ? <FeedGrid items={posts.map((post) => ({ type: "post", post }))} savedIds={NO_SAVED} onToggleSave={() => undefined} /> : null}
    </>
  );
}
