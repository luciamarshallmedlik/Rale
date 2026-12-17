import { fireEvent, render, screen } from "@testing-library/react-native";

import { OutfitsTab } from "@/components/outfits-tab";
import { addToBag } from "@/lib/bag";
import { getOutfitChoices } from "@/lib/outfit-choices";
import { deleteOutfit, getOutfits, getOutfitSuggestions, setOutfitPublic, keepSuggestion, type OutfitSuggestion, saveOutfit, suggestOutfits } from "@/lib/outfits";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/outfits", () => ({
  ...jest.requireActual("@/lib/outfits"),
  getOutfits: jest.fn(),
  setOutfitPublic: jest.fn(async () => ({ ok: true, value: null })),
  deleteOutfit: jest.fn(),
  getOutfitSuggestions: jest.fn(),
  suggestOutfits: jest.fn(),
  keepSuggestion: jest.fn(),
  saveOutfit: jest.fn(),
}));
jest.mock("@/lib/outfit-choices", () => ({ getOutfitChoices: jest.fn() }));
jest.mock("@/lib/occasions", () => ({
  getOccasions: jest.fn(async () => ({ ok: true, value: [{ id: "work", name: "Work", filters: {}, brief: "", looksFor: [] }] })),
  getOccasionCovers: jest.fn(async () => ({ ok: true, value: {} })),
  createPlannedOccasion: jest.fn(),
}));
jest.mock("@/lib/bag", () => ({ addToBag: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getOutfits).mockResolvedValue({
    ok: true,
    value: [
      {
        id: "o1",
        occasionId: "work",
        isPublic: false,
        pieces: [
          { kind: "mine", id: "jeans", name: "Jeans", photoUrl: null },
          { kind: "listing", id: "shirt", name: "Linen shirt", photoUrl: null, pricePence: 1800, forSale: true },
          { kind: "listing", id: "bag", name: "Leather bag", photoUrl: null, pricePence: 4200, forSale: true },
          { kind: "listing", id: "skirt", name: "Skirt", photoUrl: null, pricePence: 900, forSale: false },
        ],
      },
      { id: "o2", occasionId: null, isPublic: false, pieces: [{ kind: "mine", id: "coat", name: "Coat", photoUrl: null }, { kind: "mine", id: "boots", name: "Boots", photoUrl: null }] },
    ],
  });
  jest.mocked(addToBag).mockResolvedValue({ ok: true, value: null });
  jest.mocked(deleteOutfit).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getOutfitSuggestions).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(suggestOutfits).mockResolvedValue({ ok: true, value: 0 });
  jest.mocked(keepSuggestion).mockResolvedValue({ ok: true, value: null });
  jest.mocked(saveOutfit).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getOutfitChoices).mockResolvedValue({
    ok: true,
    value: {
      mine: [
        { kind: "mine", id: "vest", name: "Knit vest", photoUrl: null },
        { kind: "mine", id: "trousers", name: "Trousers", photoUrl: null },
      ],
      shop: [{ kind: "listing", id: "blazer", name: "Velvet blazer", photoUrl: null, pricePence: 6500, forSale: true }],
    },
  });
});

const monday: OutfitSuggestion = {
  id: "s1",
  title: "Monday",
  description: "Carpenter trousers with the oversized brown shirt",
  pieces: [
    { kind: "mine", id: "trousers", name: "Trousers", photoUrl: null },
    { kind: "mine", id: "shirt", name: "Shirt", photoUrl: null },
  ],
};

test("suggested outfits from my own pieces show above my outfits, and I can save one", async () => {
  jest.mocked(getOutfitSuggestions).mockResolvedValue({ ok: true, value: [monday] });
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByRole("header", { name: "Suggested for you" })).toBeOnTheScreen();
  expect(screen.getByText("Monday")).toBeOnTheScreen();
  expect(screen.getByText("Carpenter trousers with the oversized brown shirt")).toBeOnTheScreen();
  expect(screen.getAllByText("Yours").length).toBeGreaterThanOrEqual(2);
  expect(suggestOutfits).toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "Save Monday to my outfits" }));

  expect(keepSuggestion).toHaveBeenCalledWith(monday);
  expect(screen.queryByText("Monday")).toBeNull();
  expect(getOutfits).toHaveBeenCalledTimes(2);
});

test("when the server makes new suggestions, they appear", async () => {
  jest.mocked(getOutfitSuggestions).mockResolvedValueOnce({ ok: true, value: [] }).mockResolvedValueOnce({ ok: true, value: [monday] });
  jest.mocked(suggestOutfits).mockResolvedValue({ ok: true, value: 1 });
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByText("Monday")).toBeOnTheScreen();
});

test("with no suggestions, there's no Suggested for you section, and a failed suggestion says so", async () => {
  await render(<OutfitsTab userId="me" />);
  expect(await screen.findByLabelText("Outfit 1")).toBeOnTheScreen();
  expect(screen.queryByText("Suggested for you")).toBeNull();

  jest.mocked(suggestOutfits).mockResolvedValue({ ok: false, message: "We couldn't suggest outfits. Try again." });
  await render(<OutfitsTab userId="me" />);
  expect(await screen.findByText("We couldn't suggest outfits. Try again.")).toBeOnTheScreen();
});

test("my outfits show their pieces, mark what's sold, and let me buy what's still for sale", async () => {
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByLabelText("Outfit 1")).toBeOnTheScreen();
  expect(screen.getByText("Sold")).toBeOnTheScreen();
  expect(screen.getAllByRole("button", { name: /to bag/ })).toHaveLength(1);
  await fireEvent.press(screen.getByRole("button", { name: "Add 2 to bag · £60" }));
  expect(jest.mocked(addToBag).mock.calls).toEqual([["shirt"], ["bag"]]);
});

test("I can delete an outfit", async () => {
  await render(<OutfitsTab userId="me" />);
  await fireEvent.press(await screen.findByRole("button", { name: "Delete outfit 2" }));

  expect(deleteOutfit).toHaveBeenCalledWith("o2");
  expect(screen.queryByLabelText("Outfit 2")).toBeNull();
});

test("each outfit shows its pieces as Yours or their price", async () => {
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByText("Jeans with Linen shirt with Leather bag with Skirt")).toBeOnTheScreen();
  expect(screen.getAllByText("Yours")).toHaveLength(3);
  expect(screen.getByText("£18")).toBeOnTheScreen();
});

test("Make your own is a board on the page: I add pieces of mine or from Shop and save them as an outfit", async () => {
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByRole("header", { name: "Make your own" })).toBeOnTheScreen();
  expect(getOutfitChoices).toHaveBeenCalledWith("me");
  await fireEvent.press(screen.getByRole("button", { name: "Add Knit vest" }));
  expect(screen.getByRole("button", { name: "Save outfit" })).toBeDisabled();

  await fireEvent.press(screen.getByRole("button", { name: "Shop" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add Velvet blazer" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save outfit" }));

  expect(saveOutfit).toHaveBeenCalledWith(["vest"], ["blazer"], null);
  expect(getOutfits).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button", { name: "Take out Velvet blazer" })).toBeNull();
});

test("with no outfits, there's no Your outfits heading, only Make your own", async () => {
  jest.mocked(getOutfits).mockResolvedValue({ ok: true, value: [] });
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByRole("header", { name: "Make your own" })).toBeOnTheScreen();
  expect(screen.queryByText("Your outfits")).toBeNull();
});

test("my occasions sit on top like the Shop's: choosing one shows its outfits and saves new ones into it", async () => {
  await render(<OutfitsTab userId="me" />);

  expect(await screen.findByLabelText("Outfit 2")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "All", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "New occasion" })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Work" }));
  expect(screen.getByLabelText("Outfit 1")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Outfit 2")).toBeNull();
  expect(screen.getByText("Jeans with Linen shirt with Leather bag with Skirt")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Add Knit vest" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add Trousers" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save outfit" }));
  expect(saveOutfit).toHaveBeenCalledWith(["vest", "trousers"], [], "work");
});

test("I share an outfit on my page, and can stop sharing it", async () => {
  await render(<OutfitsTab userId="me" />);

  await fireEvent.press(await screen.findByRole("button", { name: "Share outfit 1" }));
  expect(setOutfitPublic).toHaveBeenCalledWith("o1", true);
  expect(getOutfits).toHaveBeenCalledWith("me");
  expect(await screen.findByText("Shared on your page · Stop sharing")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Stop sharing outfit 1" }));
  expect(setOutfitPublic).toHaveBeenLastCalledWith("o1", false);
});
