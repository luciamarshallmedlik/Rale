import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Inbox from "@/app/(app)/inbox";
import { ConversationPanel } from "@/components/conversation-thread";
import { type Conversation, getConversations } from "@/lib/messages";
import { getNotifications, markNotificationsRead, type Notification } from "@/lib/notifications";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
let mockWindowWidth = 390;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWindowWidth, height: 900, scale: 1, fontScale: 1 }),
}));
jest.mock("@/components/conversation-thread", () => ({ ConversationPanel: jest.fn(() => null) }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("@/lib/notifications", () => ({
  ...jest.requireActual("@/lib/notifications"),
  getNotifications: jest.fn(),
  markNotificationsRead: jest.fn(),
}));
jest.mock("@/lib/messages", () => ({ ...jest.requireActual("@/lib/messages"), getConversations: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "seller-id" } } }) }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { back: jest.fn(), canGoBack: jest.fn(), push: jest.fn(), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

const sale: Notification = {
  id: "n1",
  kind: "sale",
  offer: null,
  listing: null,
  price_pence: null,
  note: null,
  actor: null,
  post_id: null,
  created_at: new Date(Date.now() - 10 * 60000).toISOString(),
  read_at: null,
  order: {
    id: "order-id",
    seller_id: "seller-id",
    items_pence: 700,
    confirm_by: "2026-12-13T15:45:00Z",
    pay_by: null,
    delivery_speed: "standard",
    order_items: [{ title: "Pink taffeta shorts", price_pence: 700, listing: { front_photo_path: "seller/shorts.jpg" } }],
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWindowWidth = 390;
  jest.mocked(getConversations).mockResolvedValue({ ok: true, value: [] });
});

test("a sale shows in my inbox with its deadline, opens the sale, and marks my inbox read", async () => {
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [sale] });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  const row = await screen.findByText("You sold Pink taffeta shorts for £7. Confirm by 3:45pm on Sunday 13 December.");
  expect(screen.getByText("10m")).toBeOnTheScreen();
  expect(markNotificationsRead).toHaveBeenCalledWith("seller-id");

  await fireEvent.press(row);
  expect(router.push).toHaveBeenCalledWith("/sale/order-id");
});

test("an empty inbox has two lists, offers received and everything else, each with faded examples and what will appear there", async () => {
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [] });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  expect(await screen.findByRole("header", { name: "Offers received" })).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Everything else" })).toBeOnTheScreen();
  expect(screen.getByText("Offers on your pieces, and counter offers on yours, will appear here.")).toBeOnTheScreen();
  expect(screen.getByText("Sales, deliveries, price drops and new followers will appear here.")).toBeOnTheScreen();
  expect(screen.getAllByText("Example")).toHaveLength(2);
  expect(screen.getByText("Leah offered £32 on your Bow front top.", { includeHiddenElements: true })).toBeTruthy();
});

test("an offer goes in Offers received, and a sale in Everything else", async () => {
  const offer: Notification = {
    ...sale,
    id: "offer-notification",
    kind: "offer",
    order: null,
    offer: { id: "offer-id", seller_id: "seller-id", amount_pence: 3000, counter_pence: null, listing: { title: "Silk scarf", front_photo_path: null } },
  };
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [offer, sale] });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  const offerText = await screen.findByText("A buyer offered £30 for Silk scarf. Accept, counter or decline within 48 hours.");
  const texts = screen.getAllByText(/./).map((node) => node.props.children);
  const order = (text: string) => texts.findIndex((child) => child === text);
  expect(order("Offers received")).toBeLessThan(order(offerText.props.children));
  expect(order(offerText.props.children)).toBeLessThan(order("Everything else"));
  expect(screen.queryByText("Example")).toBeNull();
});

test("an inbox that won't load says so", async () => {
  jest.mocked(getNotifications).mockResolvedValue({ ok: false, message: "We couldn't load your inbox." });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  expect(await screen.findByText("We couldn't load your inbox.")).toBeOnTheScreen();
  expect(markNotificationsRead).not.toHaveBeenCalled();
});

test("a buyer's accepted request opens their order", async () => {
  jest.mocked(getNotifications).mockResolvedValue({
    ok: true,
    value: [{ ...sale, kind: "request_accepted", order: sale.order && { ...sale.order, seller_id: "someone-else", delivery_speed: "next_day", pay_by: "2026-12-13T11:00:00Z" } }],
  });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(await screen.findByText("Your next day request for Pink taffeta shorts was accepted. Pay by 11am on Sunday 13 December."));

  expect(router.push).toHaveBeenCalledWith("/order/order-id");
});

test("an offer shows in the seller's inbox and opens the offer", async () => {
  jest.mocked(getNotifications).mockResolvedValue({
    ok: true,
    value: [
      {
        ...sale,
        kind: "offer",
        order: null,
        offer: { id: "offer-id", seller_id: "seller-id", amount_pence: 3000, counter_pence: null, listing: { title: "Silk scarf", front_photo_path: null } },
      },
    ],
  });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(await screen.findByText("A buyer offered £30 for Silk scarf. Accept, counter or decline within 48 hours."));

  expect(router.push).toHaveBeenCalledWith("/offer/offer-id");
});

const conversation: Conversation = {
    id: "conversation-id",
    listing_id: "scarf-id",
    order_id: null,
    buyer_id: "buyer-id",
    seller_id: "seller-id",
    last_message_at: new Date().toISOString(),
    buyer: { display_name: "Maya Okafor", avatar_path: null },
    seller: { display_name: "Rosa Bennett", avatar_path: null },
    listing: { title: "Silk scarf", price_pence: 4000, front_photo_path: null },
    order: null,
    messages: [{ body: "Is it still available?", sender_id: "buyer-id", read_at: null, created_at: new Date().toISOString() }],
};

test("the inbox opens on my messages, with unread conversations marked", async () => {
  jest.mocked(getConversations).mockResolvedValue({ ok: true, value: [conversation] });
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [] });
  await render(<Inbox />);

  expect(await screen.findByText("Is it still available?")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "Maya Okafor, Silk scarf, unread" }));

  expect(router.push).toHaveBeenCalledWith("/conversation/conversation-id");
});

test("on a wide screen a conversation opens beside the list", async () => {
  mockWindowWidth = 1440;
  jest.mocked(getConversations).mockResolvedValue({ ok: true, value: [conversation] });
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [] });
  await render(<Inbox />);

  expect(await screen.findByText("Choose a conversation to read it here.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "Maya Okafor, Silk scarf, unread" }));

  expect(router.push).not.toHaveBeenCalled();
  expect(screen.queryByText("Choose a conversation to read it here.")).toBeNull();
  expect(ConversationPanel).toHaveBeenCalledWith(expect.objectContaining({ id: "conversation-id" }), undefined);
});

test("a request for tax details opens the tax details screen", async () => {
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [{ ...sale, kind: "tax_details_needed", order: null }] });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(
    await screen.findByText("You've reached HMRC's reporting threshold this year. Add your tax details so we can report your sales."),
  );

  expect(router.push).toHaveBeenCalledWith("/tax-details");
});

test("a saved piece that got cheaper shows its new price and opens the listing", async () => {
  jest.mocked(getNotifications).mockResolvedValue({
    ok: true,
    value: [{ ...sale, kind: "price_drop", order: null, price_pence: 3500, listing: { id: "listing-id", title: "Velvet blazer", front_photo_path: null } }],
  });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(await screen.findByText("Velvet blazer, which you saved, is now £35."));

  expect(router.push).toHaveBeenCalledWith("/listing/listing-id");
});

test("a seller whose listing was removed sees why and can open it", async () => {
  jest.mocked(getNotifications).mockResolvedValue({
    ok: true,
    value: [
      {
        ...sale,
        kind: "listing_removed",
        order: null,
        note: "Counterfeit brand",
        listing: { id: "listing-id", title: "Velvet blazer", front_photo_path: null },
      },
    ],
  });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(await screen.findByText("Velvet blazer was removed by RALE. Reason: Counterfeit brand"));
  expect(router.push).toHaveBeenCalledWith("/edit-listing/listing-id");
});

test("a reporter is told a decision was made", async () => {
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [{ ...sale, kind: "report_decided", order: null }] });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  expect(await screen.findByText("Thanks for your report. The RALE team looked at it and made a decision.")).toBeOnTheScreen();
});

test("someone new follows me and I can open their profile", async () => {
  jest.mocked(getNotifications).mockResolvedValue({
    ok: true,
    value: [{ ...sale, kind: "new_follower", order: null, actor: { username: "hattie", display_name: "Hattie Blake", avatar_path: null } }],
  });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(await screen.findByText("Hattie Blake started following you."));
  expect(router.push).toHaveBeenCalledWith("/profile/hattie");
});

test("a new piece for one of my occasions opens the listing", async () => {
  jest.mocked(getNotifications).mockResolvedValue({
    ok: true,
    value: [{ ...sale, kind: "occasion_match", order: null, note: "Weddings", listing: { id: "listing-id", title: "Silk slip dress", front_photo_path: null } }],
  });
  await render(<Inbox />);
  await fireEvent.press(screen.getByRole("tab", { name: "Notifications" }));

  await fireEvent.press(await screen.findByText("A new piece for Weddings: Silk slip dress."));
  expect(router.push).toHaveBeenCalledWith("/listing/listing-id");
});

test("with no messages yet, faded example conversations show, and on a wide screen an example offer beside them", async () => {
  mockWindowWidth = 1440;
  jest.mocked(getConversations).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getNotifications).mockResolvedValue({ ok: true, value: [] });
  await render(<Inbox />);

  expect(await screen.findByText("Your messages will appear here. Ask a seller about a piece from its page.")).toBeOnTheScreen();
  expect(screen.getAllByText("Example")).toHaveLength(2);
  expect(screen.getByText("Hattie Blake", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText("Hi! Would you take £32 for the bow top?", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByRole("link", { name: /Leah Morgan/ })).toBeNull();
  expect(screen.queryByText("Choose a conversation to read it here.")).toBeNull();
});
