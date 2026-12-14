import { fireEvent, render, screen } from "@testing-library/react-native";

import { OutfitsTab } from "@/components/outfits-tab";
import { addToBag } from "@/lib/bag";
import { deleteOutfit, getOutfits } from "@/lib/outfits";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/outfits", () => ({ ...jest.requireActual("@/lib/outfits"), getOutfits: jest.fn(), deleteOutfit: jest.fn() }));
jest.mock("@/lib/bag", () => ({ addToBag: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getOutfits).mockResolvedValue({
    ok: true,
    value: [
      {
        id: "o1",
        pieces: [
          { kind: "mine", id: "jeans", name: "Jeans", photoUrl: null },
          { kind: "listing", id: "shirt", name: "Linen shirt", photoUrl: null, pricePence: 1800, forSale: true },
          { kind: "listing", id: "bag", name: "Leather bag", photoUrl: null, pricePence: 4200, forSale: true },
          { kind: "listing", id: "skirt", name: "Skirt", photoUrl: null, pricePence: 900, forSale: false },
        ],
      },
      { id: "o2", pieces: [{ kind: "mine", id: "coat", name: "Coat", photoUrl: null }, { kind: "mine", id: "boots", name: "Boots", photoUrl: null }] },
    ],
  });
  jest.mocked(addToBag).mockResolvedValue({ ok: true, value: null });
  jest.mocked(deleteOutfit).mockResolvedValue({ ok: true, value: null });
});

test("my outfits show their pieces, mark what's sold, and let me buy what's still for sale", async () => {
  await render(<OutfitsTab />);

  expect(await screen.findByLabelText("Outfit 1")).toBeOnTheScreen();
  expect(screen.getByText("Sold")).toBeOnTheScreen();
  expect(screen.getAllByRole("button", { name: /to bag/ })).toHaveLength(1);
  await fireEvent.press(screen.getByRole("button", { name: "Add 2 to bag · £60" }));
  expect(jest.mocked(addToBag).mock.calls).toEqual([["shirt"], ["bag"]]);
});

test("I can delete an outfit", async () => {
  await render(<OutfitsTab />);
  await fireEvent.press(await screen.findByRole("button", { name: "Delete outfit 2" }));

  expect(deleteOutfit).toHaveBeenCalledWith("o2");
  expect(screen.queryByLabelText("Outfit 2")).toBeNull();
});

test("each outfit shows its pieces as Yours or their price, and Make your own opens my pieces", async () => {
  const choosePiece = jest.fn();
  await render(<OutfitsTab onChoosePiece={choosePiece} />);

  expect(await screen.findByText("Jeans with Linen shirt with Leather bag with Skirt")).toBeOnTheScreen();
  expect(screen.getAllByText("Yours")).toHaveLength(3);
  expect(screen.getByText("£18")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Choose a piece" }));
  expect(choosePiece).toHaveBeenCalled();
});

test("with no outfits, it says how to make one", async () => {
  jest.mocked(getOutfits).mockResolvedValue({ ok: true, value: [] });
  await render(<OutfitsTab />);

  expect(await screen.findByText(/Outfits you put together will appear here/)).toBeOnTheScreen();
});
