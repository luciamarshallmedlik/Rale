import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { ExampleConversations } from "@/components/example-conversations";
import { FormError } from "@/components/form-error";
import { colors, fonts } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import { type Conversation, conversationSubject, getConversations, otherPerson } from "@/lib/messages";
import { timeAgo } from "@/lib/notifications";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; conversations: Conversation[] };

/** M2: my conversations, newest first, as in the prototype's Inbox → Messages. */
/** `onLoaded`: told whether I have any conversations, so the Inbox can show an example thread beside the examples. */
type ConversationListProps = {
  myId: string | undefined;
  selectedId?: string | null;
  onOpen?: (conversationId: string) => void;
  onLoaded?: (hasConversations: boolean) => void;
};

export function ConversationList({ myId, selectedId, onOpen, onLoaded }: ConversationListProps) {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getConversations().then((result) => {
        if (current) {
          setState(result.ok ? { status: "loaded", conversations: result.value } : { status: "error", message: result.message });
          onLoaded?.(result.ok && result.value.length > 0);
        }
      });
      return () => {
        current = false;
      };
    }, [onLoaded]),
  );

  const now = new Date();
  if (state.status === "loading") {
    return <ActivityIndicator color={colors.ink} />;
  }
  if (state.status === "error") {
    return <FormError message={state.message} />;
  }
  if (state.conversations.length === 0) {
    return <ExampleConversations />;
  }
  return (
    <View style={styles.list}>
      {state.conversations.map((conversation) => {
        const person = otherPerson(conversation, myId);
        const name = person?.display_name ?? "RALE member";
        const subject = conversationSubject(conversation);
        const latest = conversation.messages[0];
        const unread = latest !== undefined && latest.sender_id !== myId && latest.read_at === null;
        return (
          <Pressable
            key={conversation.id}
            accessibilityRole="link"
            accessibilityLabel={`${name}, ${subject.title}${unread ? ", unread" : ""}`}
            accessibilityState={{ selected: conversation.id === selectedId }}
            onPress={() => (onOpen ? onOpen(conversation.id) : router.push(`/conversation/${conversation.id}`))}
            style={[styles.row, unread && styles.rowUnread, conversation.id === selectedId && styles.rowSelected]}
          >
            <View>
              <Avatar path={person?.avatar_path ?? null} name={name} size={44} />
              <View style={styles.piece}>{subject.photo ? <Image source={photoUrl(subject.photo)} style={styles.photo} contentFit="cover" /> : null}</View>
            </View>
            <View style={styles.details}>
              <View style={styles.top}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {conversation.last_message_at ? <Text style={styles.time}>{timeAgo(conversation.last_message_at, now)}</Text> : null}
              </View>
              <Text style={styles.preview} numberOfLines={1}>
                {latest?.body ?? subject.title}
              </Text>
            </View>
            {unread ? <View style={styles.dot} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rowSelected: {
    backgroundColor: colors.surface,
  },
  list: {
    gap: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 14,
  },
  rowUnread: {
    backgroundColor: colors.surface,
  },
  piece: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 24,
    height: 30,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.background,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  details: {
    flex: 1,
    minWidth: 0,
  },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  name: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  time: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  preview: {
    marginTop: 3,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.cobalt,
  },
});
