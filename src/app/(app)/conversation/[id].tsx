import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, photoUrl } from "@/lib/listings";
import {
  type Conversation,
  conversationSubject,
  getConversation,
  getMessages,
  isBlockedByMe,
  markConversationRead,
  mentionsOffPlatform,
  type Message,
  otherPerson,
  REPORT_REASONS,
  reportMessage,
  type ReportReason,
  sendMessage,
  setBlocked,
  watchMessages,
} from "@/lib/messages";
import { useSession } from "@/lib/session";

type Loaded = { conversation: Conversation; messages: Message[]; blocked: boolean };
type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; value: Loaded | null };

const OFF_PLATFORM_WARNING =
  "This looks like it shares contact or payment details. Paying outside RALE isn't protected: you won't get buyer protection or help if something goes wrong.";

async function loadThread(id: string, myId: string): Promise<LoadState> {
  const conversation = await getConversation(id);
  if (!conversation.ok) {
    return { status: "error", message: conversation.message };
  }
  if (!conversation.value) {
    return { status: "loaded", value: null };
  }
  const other = conversation.value.buyer_id === myId ? conversation.value.seller_id : conversation.value.buyer_id;
  const [messages, blocked] = await Promise.all([getMessages(id), isBlockedByMe(other)]);
  if (!messages.ok) {
    return { status: "error", message: messages.message };
  }
  if (!blocked.ok) {
    return { status: "error", message: blocked.message };
  }
  return { status: "loaded", value: { conversation: conversation.value, messages: messages.value, blocked: blocked.value } };
}

/** M2: one conversation about a listing or an order. */
export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useSession().session?.user.id;
  const [loaded, setLoaded] = useState<{ id: string; state: LoadState } | null>(null);

  useEffect(() => {
    if (!myId) {
      return;
    }
    let current = true;
    loadThread(id, myId).then((state) => {
      if (current) {
        setLoaded({ id, state });
        markConversationRead(id);
      }
    });
    return () => {
      current = false;
    };
  }, [id, myId]);

  const state: LoadState = loaded?.id === id ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.value ? <Text style={styles.text}>We couldn&apos;t find that conversation.</Text> : null}
        {state.status === "loaded" && state.value && myId ? <Thread key={id} loaded={state.value} myId={myId} /> : null}
      </View>
    </ScrollView>
  );
}

function Thread({ loaded, myId }: { loaded: Loaded; myId: string }) {
  const { conversation } = loaded;
  const [messages, setMessages] = useState(loaded.messages);
  const [blocked, setBlockedState] = useState(loaded.blocked);
  const [text, setText] = useState("");
  const [warned, setWarned] = useState<string | null>(null);
  const [busy, setBusy] = useState<"send" | "block" | null>(null);
  const [confirmingBlock, setConfirmingBlock] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const person = otherPerson(conversation, myId);
  const name = person?.display_name ?? "RALE member";
  const otherId = conversation.buyer_id === myId ? conversation.seller_id : conversation.buyer_id;
  const subject = conversationSubject(conversation);
  const isSeller = conversation.seller_id === myId;

  useEffect(
    () =>
      watchMessages(conversation.id, (message) => {
        setMessages((now) => (now.some((existing) => existing.id === message.id) ? now : [...now, message]));
        if (message.sender_id !== myId) {
          markConversationRead(conversation.id);
        }
      }),
    [conversation.id, myId],
  );

  async function send() {
    const body = text.trim();
    if (body.length === 0) {
      return;
    }
    if (mentionsOffPlatform(body) && warned !== body) {
      setWarned(body);
      return;
    }
    setBusy("send");
    setError(null);
    const result = await sendMessage(conversation.id, body);
    if (result.ok) {
      const latest = await getMessages(conversation.id);
      if (latest.ok) {
        setMessages(latest.value);
      }
      setText("");
      setWarned(null);
    } else {
      setError(result.message);
    }
    setBusy(null);
  }

  async function toggleBlock(block: boolean) {
    setBusy("block");
    setError(null);
    const result = await setBlocked(otherId, block);
    setBusy(null);
    setConfirmingBlock(false);
    if (result.ok) {
      setBlockedState(block);
    } else {
      setError(result.message);
    }
  }

  function openSubject() {
    if (conversation.listing_id) {
      router.push(`/listing/${conversation.listing_id}`);
    } else if (conversation.order_id) {
      router.push(isSeller ? `/sale/${conversation.order_id}` : `/order/${conversation.order_id}`);
    }
  }

  return (
    <>
      <View style={styles.person}>
        <Avatar path={person?.avatar_path ?? null} name={name} size={38} />
        <Text accessibilityRole="header" style={styles.name}>
          {name}
        </Text>
      </View>
      <Pressable accessibilityRole="link" onPress={openSubject} style={styles.subject}>
        <View style={styles.thumb}>{subject.photo ? <Image source={photoUrl(subject.photo)} style={styles.photo} contentFit="cover" /> : null}</View>
        <View style={styles.grow}>
          <Text style={styles.text}>{subject.title}</Text>
          <Text style={styles.muted}>
            {isSeller ? "You're selling" : "You're buying"}
            {conversation.listing?.price_pence ? ` · ${formatPrice(conversation.listing.price_pence)}` : ""}
          </Text>
        </View>
        <Text style={styles.view}>View</Text>
      </Pressable>

      <View style={styles.thread}>
        {messages.length === 0 ? <Text style={styles.muted}>Ask {name} anything about it.</Text> : null}
        {messages.map((message) => {
          const mine = message.sender_id === myId;
          return (
            <View key={message.id} style={[styles.messageRow, mine && styles.messageRowMine]}>
              <Pressable
                accessibilityLabel={mine ? message.body : `${name}: ${message.body}`}
                accessibilityHint={mine ? undefined : "Shows the option to report this message"}
                disabled={mine}
                onPress={() => setReporting((now) => (now === message.id ? null : message.id))}
                style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}
              >
                <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{message.body}</Text>
              </Pressable>
              {reporting === message.id ? <ReportForm messageId={message.id} onDone={() => setReporting(null)} /> : null}
            </View>
          );
        })}
      </View>

      <FormError message={error} />
      {blocked ? (
        <View style={styles.card}>
          <Text style={styles.text}>You&apos;ve blocked {name}. You can&apos;t message each other, and they can&apos;t make offers on your pieces.</Text>
          <Button label={`Unblock ${name}`} variant="secondary" onPress={() => toggleBlock(false)} busy={busy === "block"} />
        </View>
      ) : (
        <>
          <TextField label="Message" value={text} onChangeText={setText} multiline maxLength={1000} />
          {warned === text.trim() && warned !== null ? <Text style={styles.warning}>{OFF_PLATFORM_WARNING}</Text> : null}
          <Button label={warned === text.trim() && warned !== null ? "Send anyway" : "Send"} onPress={send} busy={busy === "send"} disabled={text.trim().length === 0} />
          {confirmingBlock ? (
            <View style={styles.card}>
              <Text style={styles.text}>Block {name}? You won&apos;t be able to message each other, and they won&apos;t be able to make offers on your pieces.</Text>
              <Button label={`Block ${name}`} onPress={() => toggleBlock(true)} busy={busy === "block"} />
              <Button label="Cancel" variant="secondary" onPress={() => setConfirmingBlock(false)} />
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setConfirmingBlock(true)} style={styles.blockLink}>
              <Text style={styles.blockLinkText}>Block {name}</Text>
            </Pressable>
          )}
        </>
      )}
    </>
  );
}

function ReportForm({ messageId, onDone }: { messageId: string; onDone: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) {
      setError("Choose a reason.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await reportMessage(messageId, reason, detail);
    setBusy(false);
    if (result.ok) {
      setSent(true);
    } else {
      setError(result.message);
    }
  }

  if (sent) {
    return (
      <View style={styles.card}>
        <Text style={styles.text}>Thanks. Our team will look at this message.</Text>
        <Button label="Done" variant="secondary" onPress={onDone} />
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.text}>Report this message</Text>
      <View style={styles.chips}>
        {REPORT_REASONS.map((option) => (
          <Chip key={option.value} label={option.label} selected={reason === option.value} onPress={() => setReason(option.value)} />
        ))}
      </View>
      <TextField label="Anything else? (optional)" value={detail} onChangeText={setDetail} maxLength={500} multiline />
      <FormError message={error} />
      <Button label="Send report" onPress={send} busy={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  subject: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  thumb: {
    width: 40,
    height: 52,
    borderRadius: radius.small,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  view: {
    fontFamily: fonts.body,
    fontSize: 13,
    textDecorationLine: "underline",
    color: colors.ink,
  },
  thread: {
    gap: 10,
    paddingVertical: 8,
  },
  messageRow: {
    alignItems: "flex-start",
    gap: 6,
  },
  messageRowMine: {
    alignItems: "flex-end",
  },
  bubble: {
    maxWidth: "75%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  bubbleMine: {
    backgroundColor: colors.ink,
  },
  bubbleTheirs: {
    backgroundColor: colors.surface,
  },
  bubbleText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  bubbleTextMine: {
    color: colors.background,
  },
  card: {
    alignSelf: "stretch",
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  warning: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.error,
  },
  blockLink: {
    alignSelf: "center",
    minHeight: 32,
    justifyContent: "center",
  },
  blockLinkText: {
    fontFamily: fonts.body,
    fontSize: 13,
    textDecorationLine: "underline",
    color: colors.muted,
  },
});
