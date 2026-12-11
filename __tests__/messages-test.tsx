import { fireEvent, render, screen } from "@testing-library/react-native";

import ConversationScreen from "@/app/(app)/conversation/[id]";
import {
  type Conversation,
  getConversation,
  getMessages,
  isBlockedByMe,
  mentionsOffPlatform,
  reportMessage,
  sendMessage,
  setBlocked,
} from "@/lib/messages";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("@/lib/profiles", () => ({ avatarUrl: jest.fn() }));
jest.mock("@/lib/messages", () => ({
  ...jest.requireActual("@/lib/messages"),
  getConversation: jest.fn(),
  getMessages: jest.fn(),
  isBlockedByMe: jest.fn(),
  markConversationRead: jest.fn(),
  reportMessage: jest.fn(),
  sendMessage: jest.fn(),
  setBlocked: jest.fn(),
  watchMessages: () => () => undefined,
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "seller-id" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => ({ id: "conversation-id" }),
}));

const conversation: Conversation = {
  id: "conversation-id",
  listing_id: "scarf-id",
  order_id: null,
  buyer_id: "buyer-id",
  seller_id: "seller-id",
  last_message_at: "2026-12-11T09:00:00Z",
  buyer: { display_name: "Maya Okafor", avatar_path: null },
  seller: { display_name: "Rosa Bennett", avatar_path: null },
  listing: { title: "Silk scarf", price_pence: 4000, front_photo_path: null },
  order: null,
  messages: [],
};
const question = { id: "m1", sender_id: "buyer-id", body: "Is it still available?", created_at: "2026-12-11T09:00:00Z" };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getConversation).mockResolvedValue({ ok: true, value: conversation });
  jest.mocked(getMessages).mockResolvedValue({ ok: true, value: [question] });
  jest.mocked(isBlockedByMe).mockResolvedValue({ ok: true, value: false });
  jest.mocked(sendMessage).mockResolvedValue({ ok: true, value: null });
  jest.mocked(reportMessage).mockResolvedValue({ ok: true, value: null });
  jest.mocked(setBlocked).mockResolvedValue({ ok: true, value: null });
});

test("phone numbers, emails and payment links are spotted, ordinary messages aren't", () => {
  expect(mentionsOffPlatform("Call me on 07700 900123")).toBe(true);
  expect(mentionsOffPlatform("email maya@example.com")).toBe(true);
  expect(mentionsOffPlatform("I can pay by PayPal")).toBe(true);
  expect(mentionsOffPlatform("Is the waist 28 inches? It fits a size 10")).toBe(false);
});

test("I see the conversation and what it's about, and can reply", async () => {
  await render(<ConversationScreen />);

  expect(await screen.findByText("Maya Okafor")).toBeOnTheScreen();
  expect(screen.getByText("Silk scarf")).toBeOnTheScreen();
  expect(screen.getByText("You're selling · £40")).toBeOnTheScreen();
  expect(screen.getByText("Is it still available?")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Message"), "Yes, it is");
  await fireEvent.press(screen.getByRole("button", { name: "Send" }));

  expect(sendMessage).toHaveBeenCalledWith("conversation-id", "Yes, it is");
});

test("contact or payment details get a warning first, then can be sent anyway", async () => {
  await render(<ConversationScreen />);

  await fireEvent.changeText(await screen.findByLabelText("Message"), "Pay me on PayPal instead");
  await fireEvent.press(screen.getByRole("button", { name: "Send" }));

  expect(screen.getByText(/Paying outside RALE isn't protected/)).toBeOnTheScreen();
  expect(sendMessage).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Send anyway" }));
  expect(sendMessage).toHaveBeenCalledWith("conversation-id", "Pay me on PayPal instead");
});

test("I can report a message with a reason", async () => {
  await render(<ConversationScreen />);

  await fireEvent.press(await screen.findByLabelText("Maya Okafor: Is it still available?"));
  await fireEvent.press(screen.getByRole("button", { name: "Spam or a scam" }));
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));

  expect(reportMessage).toHaveBeenCalledWith("m1", "spam_or_scam", "");
  expect(await screen.findByText("Thanks. Our team will look at this message.")).toBeOnTheScreen();
});

test("I can block the other person after confirming, and unblock them", async () => {
  await render(<ConversationScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Block Maya Okafor" }));
  await fireEvent.press(screen.getByRole("button", { name: "Block Maya Okafor" }));

  expect(setBlocked).toHaveBeenCalledWith("buyer-id", true);
  expect(await screen.findByText(/You've blocked Maya Okafor/)).toBeOnTheScreen();
  expect(screen.queryByLabelText("Message")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Unblock Maya Okafor" }));
  expect(setBlocked).toHaveBeenCalledWith("buyer-id", false);
});
