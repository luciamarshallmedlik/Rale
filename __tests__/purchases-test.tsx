import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Purchases from "@/app/(app)/purchases";
import { getPurchases, type Purchase } from "@/lib/purchases";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("@/lib/purchases", () => ({ ...jest.requireActual("@/lib/purchases"), getPurchases: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "buyer-id" } } }) }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { back: jest.fn(), canGoBack: jest.fn(), push: jest.fn(), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

const TIMERS = ["nextTick", "setImmediate", "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "queueMicrotask"] as const;

const purchase: Purchase = {
  id: "order-1",
  status: "placed",
  items_pence: 3800,
  arrives_on: "2026-12-17",
  pay_by: null,
  confirm_by: "2026-12-14T09:00:00Z",
  created_at: "2026-12-11T09:00:00Z",
  seller: { display_name: "Rosa Bennett" },
  order_items: [{ title: "Red ballet flats", listing: { front_photo_path: "flats.jpg" } }],
  shipment: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date("2026-12-12T09:00:00Z"), doNotFake: [...TIMERS] });
});
afterEach(() => {
  jest.useRealTimers();
});

test("my purchases are grouped by where they are, and open their order", async () => {
  jest.mocked(getPurchases).mockResolvedValue({
    ok: true,
    value: [
      purchase,
      { ...purchase, id: "order-2", order_items: [...purchase.order_items, ...purchase.order_items], shipment: { tracking: "out_for_delivery" } },
      { ...purchase, id: "order-3", order_items: [{ title: "Argyle jumper", listing: null }], shipment: { tracking: "delivered" } },
      { ...purchase, id: "order-4", status: "cancelled", order_items: [{ title: "Silk scarf", listing: null }] },
    ],
  });
  await render(<Purchases />);

  expect(await screen.findByText("On its way")).toBeOnTheScreen();
  expect(screen.getByText("Arrives Thursday 17 December")).toBeOnTheScreen();
  expect(screen.getByText("Red ballet flats and 1 more")).toBeOnTheScreen();
  expect(screen.getByText("Out for delivery")).toBeOnTheScreen();
  expect(screen.getByText("Bought")).toBeOnTheScreen();
  expect(screen.getByText("Argyle jumper · £38")).toBeOnTheScreen();
  expect(screen.getByText("Cancelled and refunded")).toBeOnTheScreen();
  expect(screen.getAllByText("From Rosa Bennett")).toHaveLength(4);

  await fireEvent.press(screen.getByRole("link", { name: "Red ballet flats, Arrives Thursday 17 December" }));
  expect(router.push).toHaveBeenCalledWith("/order/order-1");
});

test("requests show while the seller can answer, then as not going ahead", async () => {
  jest.mocked(getPurchases).mockResolvedValue({
    ok: true,
    value: [
      { ...purchase, id: "r1", status: "requested", confirm_by: "2026-12-12T11:00:00Z" },
      { ...purchase, id: "r2", status: "requested", confirm_by: "2026-12-12T08:00:00Z", order_items: [{ title: "Silk scarf", listing: null }] },
    ],
  });
  await render(<Purchases />);

  expect(await screen.findByText("Request sent")).toBeOnTheScreen();
  expect(screen.getAllByText("Not going ahead")).toHaveLength(2);
  expect(screen.getByRole("link", { name: "Silk scarf, Not going ahead" })).toBeOnTheScreen();
});

test("with nothing bought yet, I'm told what will appear", async () => {
  jest.mocked(getPurchases).mockResolvedValue({ ok: true, value: [] });
  await render(<Purchases />);

  expect(await screen.findByText("Nothing yet. Pieces you buy show up here, with where they are.")).toBeOnTheScreen();
});
