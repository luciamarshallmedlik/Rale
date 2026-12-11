import { render, screen } from "@testing-library/react-native";

import AddressesScreen from "@/app/(app)/addresses";
import { getLastAddress } from "@/lib/checkout";
import { getSellerSettings, NEW_SELLER_SETTINGS } from "@/lib/seller";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/checkout", () => ({ getLastAddress: jest.fn() }));
jest.mock("@/lib/seller", () => ({ ...jest.requireActual("@/lib/seller"), getSellerSettings: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() } }));

test("I see my delivery address from my last order and the address couriers collect from", async () => {
  jest.mocked(getLastAddress).mockResolvedValue({ name: "Maya", address: "12 Mare Street", town: "London", postcode: "E8 3PN" });
  jest.mocked(getSellerSettings).mockResolvedValue({
    ok: true,
    value: { ...NEW_SELLER_SETTINGS, collection_address: "1 Test Row", collection_town: "London", collection_postcode: "N1 1AA" },
  });
  await render(<AddressesScreen />);

  expect(await screen.findByText("Maya, 12 Mare Street, London, E8 3PN")).toBeOnTheScreen();
  expect(screen.getByDisplayValue("1 Test Row")).toBeOnTheScreen();
});

test("before ordering, it says there's no delivery address yet", async () => {
  jest.mocked(getLastAddress).mockResolvedValue(null);
  jest.mocked(getSellerSettings).mockResolvedValue({ ok: true, value: NEW_SELLER_SETTINGS });
  await render(<AddressesScreen />);

  expect(await screen.findByText("You haven't ordered anything yet.")).toBeOnTheScreen();
});
