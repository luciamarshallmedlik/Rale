import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type ConversationRow = Database["public"]["Tables"]["conversations"]["Row"];
type MessageRow = Database["public"]["Tables"]["messages"]["Row"];
type Person = { display_name: string; avatar_path: string | null };

export type Message = Pick<MessageRow, "id" | "sender_id" | "body" | "created_at">;
export type ReportReason = Database["public"]["Enums"]["report_reason"];

export type Conversation = Pick<ConversationRow, "id" | "listing_id" | "order_id" | "buyer_id" | "seller_id" | "last_message_at"> & {
  buyer: Person | null;
  seller: Person | null;
  listing: { title: string; price_pence: number | null; front_photo_path: string | null } | null;
  order: { order_number: string; order_items: { title: string; listing: { front_photo_path: string | null } | null }[] } | null;
  messages: Pick<MessageRow, "body" | "sender_id" | "read_at" | "created_at">[];
};

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam_or_scam", label: "Spam or a scam" },
  { value: "abusive", label: "Abusive or harassing" },
  { value: "paying_outside_rale", label: "Asking to pay outside RALE" },
  { value: "something_else", label: "Something else" },
];

const CONVERSATION_COLUMNS =
  "id, listing_id, order_id, buyer_id, seller_id, last_message_at, buyer:profiles!conversations_buyer_id_fkey (display_name, avatar_path), seller:profiles!conversations_seller_id_fkey (display_name, avatar_path), listing:listings (title, price_pence, front_photo_path), order:orders (order_number, order_items (title, listing:listings (front_photo_path))), messages (body, sender_id, read_at, created_at)";
const LOAD_ERROR = "We couldn't load your messages. Check your connection and try again.";

/** My conversations that have messages, newest first, each with its latest message. */
export async function getConversations(): Promise<Result<Conversation[]>> {
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .not("last_message_at", "is", null)
    .order("last_message_at", { ascending: false })
    .order("created_at", { referencedTable: "messages", ascending: false })
    .limit(1, { referencedTable: "messages" })
    .limit(100);
  if (error) {
    console.error("Loading conversations failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function getConversation(id: string): Promise<Result<Conversation | null>> {
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("id", id)
    .order("created_at", { referencedTable: "messages", ascending: false })
    .limit(1, { referencedTable: "messages" })
    .maybeSingle();
  if (error) {
    console.error("Loading conversation failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function getMessages(conversationId: string): Promise<Result<Message[]>> {
  const { data, error } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) {
    console.error("Loading messages failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** Opens the conversation about a listing or an order, starting one if needed. Returns its id. */
export async function startConversation(about: { listingId: string } | { orderId: string }): Promise<Result<string>> {
  const { data, error } = await supabase.rpc(
    "start_conversation",
    "listingId" in about ? { p_listing_id: about.listingId } : { p_order_id: about.orderId },
  );
  if (error || typeof data !== "string") {
    return failure("Starting conversation", error ?? { code: "", message: "No conversation returned" });
  }
  return { ok: true, value: data };
}

export async function sendMessage(conversationId: string, body: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("send_message", { p_conversation_id: conversationId, p_body: body });
  return error ? failure("Sending message", error) : { ok: true, value: null };
}

/** Marks the other person's messages read. Failing only leaves them unread, so it's logged, not shown. */
export async function markConversationRead(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
  if (error) {
    console.error("Marking conversation read failed", error);
  }
}

export async function isBlockedByMe(userId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.from("blocks").select("blocked_id").eq("blocked_id", userId).maybeSingle();
  if (error) {
    console.error("Loading block failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data !== null };
}

export type BlockedAccount = { id: string; username: string; display_name: string; avatar_path: string | null };

/** A7: the people I've blocked, most recent first. */
export async function getBlockedAccounts(): Promise<Result<BlockedAccount[]>> {
  const { data, error } = await supabase
    .from("blocks")
    .select("blocked:profiles!blocks_blocked_id_fkey (id, username, display_name, avatar_path)")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading blocked accounts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data.flatMap((row) => (row.blocked ? [row.blocked] : [])) };
}

export async function setBlocked(userId: string, blocked: boolean): Promise<Result<null>> {
  const { error } = blocked
    ? await supabase.rpc("block_user", { p_user_id: userId })
    : await supabase.rpc("unblock_user", { p_user_id: userId });
  return error ? failure(blocked ? "Blocking" : "Unblocking", error) : { ok: true, value: null };
}

export async function reportMessage(messageId: string, reason: ReportReason, detail: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("report_message", { p_message_id: messageId, p_reason: reason, p_detail: detail });
  return error ? failure("Reporting message", error) : { ok: true, value: null };
}

function readMessage(value: unknown): Message | null {
  const get = (key: string) => (typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined);
  const [id, senderId, body, createdAt] = ["id", "sender_id", "body", "created_at"].map(get);
  if (typeof id !== "string" || typeof senderId !== "string" || typeof body !== "string" || typeof createdAt !== "string") {
    return null;
  }
  return { id, sender_id: senderId, body, created_at: createdAt };
}

/** Calls `onMessage` for each new message in the conversation while it's open. Returns a function that stops. */
export function watchMessages(conversationId: string, onMessage: (message: Message) => void): () => void {
  const channel = supabase
    .channel(`messages:${conversationId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
      const message = readMessage(payload.new);
      if (message) {
        onMessage(message);
      }
    })
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

const PHONE = /(?:\+44|\b0)\s?\d(?:[\s-]?\d){8,10}\b/;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const PAYMENT = /paypal|venmo|monzo\.me|revolut|cash\s?app|buy\.stripe\.com|bank transfer|sort code|\biban\b|account number/i;

/** True when a message looks like it shares a phone number, email or payment link, so the sender is warned. */
export function mentionsOffPlatform(text: string): boolean {
  return PHONE.test(text) || EMAIL.test(text) || PAYMENT.test(text);
}

/** Who I'm talking to in a conversation. */
export function otherPerson(conversation: Conversation, myId: string | undefined): Person | null {
  return conversation.buyer_id === myId ? conversation.seller : conversation.buyer;
}

/** What the conversation is about: the listing's title, or the order and its first piece. */
export function conversationSubject(conversation: Conversation): { title: string; photo: string | null } {
  if (conversation.listing) {
    return { title: conversation.listing.title, photo: conversation.listing.front_photo_path };
  }
  const first = conversation.order?.order_items[0];
  return {
    title: conversation.order ? `Order ${conversation.order.order_number}` : "A piece",
    photo: first?.listing?.front_photo_path ?? null,
  };
}

export async function getUnreadMessageCount(myId: string): Promise<number | null> {
  const { count, error } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .is("read_at", null)
    .neq("sender_id", myId);
  if (error) {
    console.error("Counting unread messages failed", error);
    return null;
  }
  return count;
}
