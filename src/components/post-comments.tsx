import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { addComment, deleteComment, getComments, MAX_COMMENT, type PostComment, threaded } from "@/lib/comments";

type PostCommentsProps = { postId: string; postAuthorId: string; myId: string | undefined };

/** P5: comments and one level of replies. People delete their own; the post's author can delete any. */
export function PostComments({ postId, postAuthorId, myId }: PostCommentsProps) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [version, setVersion] = useState(0);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getComments(postId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setComments(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [postId, version]);

  async function send() {
    if (!myId) {
      return;
    }
    setBusy(true);
    const result = await addComment(myId, postId, draft, replyTo?.id ?? null);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setDraft("");
    setReplyTo(null);
    setError(null);
    setVersion((previous) => previous + 1);
  }

  async function remove(commentId: string) {
    const result = await deleteComment(commentId);
    if (!result.ok) {
      return setError(result.message);
    }
    setVersion((previous) => previous + 1);
  }

  function renderComment(comment: PostComment, isReply: boolean) {
    const canDelete = myId !== undefined && (comment.author_id === myId || postAuthorId === myId);
    return (
      <View key={comment.id} style={[styles.comment, isReply && styles.reply]}>
        <Avatar path={comment.author?.avatar_path ?? null} name={comment.author?.display_name ?? ""} size={28} />
        <View style={styles.commentBody}>
          <Text style={styles.name}>{comment.author?.display_name}</Text>
          <Text style={styles.text}>{comment.body}</Text>
          <View style={styles.actions}>
            {!isReply && myId ? <Action label="Reply" name={`Reply to ${comment.author?.display_name}`} onPress={() => setReplyTo(comment)} /> : null}
            {canDelete ? <Action label="Delete" name="Delete comment" onPress={() => remove(comment.id)} /> : null}
            {myId && comment.author_id !== myId ? (
              <Action
                label="Report"
                name="Report comment"
                onPress={() => router.push({ pathname: "/report", params: { kind: "comment", id: comment.id, name: "this comment" } })}
              />
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{comments.length === 1 ? "1 comment" : `${comments.length} comments`}</Text>
      {threaded(comments).map(({ comment, replies }) => (
        <View key={comment.id}>
          {renderComment(comment, false)}
          {replies.map((reply) => renderComment(reply, true))}
        </View>
      ))}
      {myId ? (
        <>
          {replyTo ? (
            <Pressable accessibilityRole="button" onPress={() => setReplyTo(null)}>
              <Text style={styles.muted}>Replying to {replyTo.author?.display_name}. Tap to cancel.</Text>
            </Pressable>
          ) : null}
          <View style={styles.compose}>
            <TextInput
              accessibilityLabel={replyTo ? "Your reply" : "Add a comment"}
              placeholder={replyTo ? "Your reply" : "Add a comment"}
              placeholderTextColor={colors.muted}
              value={draft}
              onChangeText={setDraft}
              maxLength={MAX_COMMENT}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={replyTo ? "Reply" : "Post"}
              accessibilityState={{ busy, disabled: busy || draft.trim() === "" }}
              disabled={busy || draft.trim() === ""}
              onPress={send}
              style={[styles.post, draft.trim() === "" && styles.postEmpty]}
            >
              <Text style={styles.postLabel}>{replyTo ? "Reply" : "Post"}</Text>
            </Pressable>
          </View>
        </>
      ) : null}
      <FormError message={error} />
    </View>
  );
}

function Action({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} hitSlop={6}>
      <Text style={styles.action}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 20,
    color: colors.ink,
  },
  compose: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  post: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  postEmpty: {
    backgroundColor: colors.muted,
  },
  postLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
  },
  comment: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 6,
  },
  reply: {
    marginLeft: 38,
  },
  commentBody: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  actions: {
    flexDirection: "row",
    gap: 16,
    marginTop: 2,
  },
  action: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
});
