import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Shop from "@/app/(app)/shop";
import { getShopOptions, type ListingSummary, NO_FILTERS, searchShop } from "@/lib/listings";
import { createOccasion, deleteOccasion, getOccasionCovers,
  getOccasions, type Occasion, saveOccasionFilters } from "@/lib/occasions";
import { getMyFitting } from "@/lib/fitting";
import { getSavedListings } from "@/lib/saved";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const blouse: ListingSummary = {
  id: "blouse-id",
  title: "Frill collar pink blouse",
  price_pence: 1000,
  size: "12",
  delivery_speeds: ["next_day", "standard"],
  front_photo_path: "seller/blouse.jpg",
  status: "live",
};

const work: Occasion = { id: "work-id", name: "Work", filters: { ...NO_FILTERS, sizes: ["12"] } };

jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  searchShop: jest.fn(),
  getShopOptions: jest.fn(),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/occasions", () => ({
  ...jest.requireActual("@/lib/occasions"),
  getOccasions: jest.fn(),
  getOccasionCovers: jest.fn(),
  createOccasion: jest.fn(),
  renameOccasion: jest.fn(),
  saveOccasionFilters: jest.fn(),
  deleteOccasion: jest.fn(),
}));
jest.mock("@/lib/saved", () => ({
  getSavedListings: jest.fn(),
  useSavedIds: () => ({ savedIds: new Set(), toggleSave: jest.fn(), error: null }),
}));
jest.mock("@/lib/fitting", () => ({ ...jest.requireActual("@/lib/fitting"), getMyFitting: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
let mockParams: { occasion?: string } = {};
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => mockParams }));

const search = jest.mocked(searchShop);
const options = jest.mocked(getShopOptions);
const occasions = jest.mocked(getOccasions);

beforeEach(() => {
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: null });
  jest.clearAllMocks();
  mockParams = {};
  search.mockResolvedValue({ ok: true, value: [blouse] });
  occasions.mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: {} });
  options.mockResolvedValue({
    ok: true,
    value: { sizes: ["12"], colours: ["Pink"], conditions: ["Excellent"], brands: [{ id: 4, name: "COS" }] },
  });
});

test("the Shop shows each piece with its price, size and fastest delivery", async () => {
  await render(<Shop />);

  expect(await screen.findByText("Frill collar pink blouse")).toBeOnTheScreen();
  expect(screen.getByText("£10")).toBeOnTheScreen();
  expect(screen.getByText("Size 12 · Next day")).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "All" })).toBeOnTheScreen();
  expect(search).toHaveBeenCalledWith(NO_FILTERS);
});

test("searching looks for the words I typed", async () => {
  await render(<Shop />);

  await fireEvent.changeText(screen.getByLabelText("Search All"), "pink blouse");
  await fireEvent(screen.getByLabelText("Search All"), "submitEditing");

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, query: "pink blouse" });
});

test("filters combine and apply as soon as I choose them", async () => {
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Brands/ }));
  await fireEvent.press(screen.getByRole("button", { name: "12" }));
  await fireEvent.press(screen.getByRole("button", { name: "COS" }));

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, soldBy: "brands", sizes: ["12"], brandIds: [4] });
  expect(screen.getByRole("button", { name: "Filters · 3" })).toBeOnTheScreen();
});

test("choosing a delivery speed shows only pieces that can arrive that fast", async () => {
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "Delivery speed" }));
  await fireEvent.press(screen.getByRole("button", { name: /Same day/ }));

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, deliverySpeeds: ["same_day"] });
  expect(screen.getAllByRole("button", { name: "Same day" }).length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByRole("button", { name: /Standard/ }));
  expect(search).toHaveBeenLastCalledWith(NO_FILTERS);
});

test("no results says so and offers to clear my filters", async () => {
  search.mockResolvedValue({ ok: true, value: [] });
  await render(<Shop />);
  await fireEvent.changeText(screen.getByLabelText("Search All"), "zebra");
  await fireEvent(screen.getByLabelText("Search All"), "submitEditing");

  expect(await screen.findByText("Nothing matches that yet")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));

  expect(search).toHaveBeenLastCalledWith(NO_FILTERS);
  expect(screen.getByLabelText("Search All")).toHaveDisplayValue("");
});

test("a failed search shows a clear message", async () => {
  search.mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Shop />);

  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load this. Check your connection and try again.");
});

test("choosing an occasion shows pieces that match its own filters", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);

  await fireEvent.press(await screen.findByRole("button", { name: "Work" }));

  expect(screen.getByRole("header", { name: "Work" })).toBeOnTheScreen();
  expect(screen.getByLabelText("Search Work")).toBeOnTheScreen();
  expect(search).toHaveBeenLastCalledWith(work.filters);
});

test("a link to an occasion opens it", async () => {
  mockParams = { occasion: "work-id" };
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);

  expect(await screen.findByRole("header", { name: "Work" })).toBeOnTheScreen();
  expect(search).toHaveBeenLastCalledWith(work.filters);
});

test("I can create an occasion and it opens straight away", async () => {
  jest.mocked(createOccasion).mockResolvedValue({ ok: true, value: { id: "b-id", name: "Bella’s 30th", filters: NO_FILTERS } });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Bella’s 30th");
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  expect(createOccasion).toHaveBeenCalledWith("Bella’s 30th", NO_FILTERS);
  expect(await screen.findByRole("header", { name: "Bella’s 30th" })).toBeOnTheScreen();
});

test("an occasion needs a name, and a duplicate name is explained", async () => {
  jest.mocked(createOccasion).mockResolvedValue({ ok: false, message: "You already have an occasion with that name." });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Give the occasion a name.");
  expect(createOccasion).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Work");
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("You already have an occasion with that name.");
});

test("filters I choose inside an occasion are saved to it", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  jest.mocked(saveOccasionFilters).mockResolvedValue({ ok: true, value: null });
  await render(<Shop />);

  await fireEvent.press(await screen.findByRole("button", { name: "Work" }));
  await fireEvent.press(screen.getByRole("button", { name: "Delivery speed" }));
  await fireEvent.press(screen.getByRole("button", { name: /Next day/ }));

  const expected = { ...work.filters, deliverySpeeds: ["next_day"] };
  expect(saveOccasionFilters).toHaveBeenCalledWith("work-id", expected);
  expect(search).toHaveBeenLastCalledWith(expected);
});

test("I can remove an occasion while editing", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  jest.mocked(deleteOccasion).mockResolvedValue({ ok: true, value: null });
  await render(<Shop />);

  await fireEvent.press(await screen.findByRole("button", { name: "Edit occasions" }));
  await fireEvent.press(screen.getByRole("button", { name: "Remove Work" }));

  expect(deleteOccasion).toHaveBeenCalledWith("work-id");
  await waitFor(() => expect(screen.queryByRole("button", { name: "Work" })).not.toBeOnTheScreen());
});

test("Saved shows the pieces I've saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "Saved" }));

  expect(getSavedListings).toHaveBeenCalledWith("u1");
  expect(await screen.findByText("Nothing saved here yet")).toBeOnTheScreen();
});

test("My rules explains that they come from Your Fitting", async () => {
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "My rules" }));

  expect(screen.getByText(/Your rules come from Your Fitting/)).toBeOnTheScreen();
});

test("a new occasion starts from my Fitting colours and fabrics, and suggests my Fitting moments", async () => {
  jest.mocked(getMyFitting).mockResolvedValue({
    ok: true,
    value: {
      answers: { palettes: ["Cobalt and cream"], never_colours: ["Black"], fabrics: ["Wool", "Knitwear", "Technical"], never_fabrics: ["Wool"], occasions: ["Weddings"] },
      finishedAt: "2026-12-14T10:00:00Z",
      skippedAt: null,
    },
  });
  jest.mocked(createOccasion).mockResolvedValue({ ok: true, value: { id: "w-id", name: "Weddings", filters: NO_FILTERS } });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  expect(await screen.findByText("It starts with your Fitting colours and fabrics. Change them in Filters.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Weddings" }));
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  const [name, filters] = jest.mocked(createOccasion).mock.calls[0];
  expect(name).toBe("Weddings");
  expect(filters?.colours).toEqual(expect.arrayContaining(["Blue", "Cream"]));
  expect(filters?.colours).not.toContain("Black");
  expect(filters?.fabrics).toEqual(["Knit"]);
});

test("Your occasions sits at the top of the Shop, each with photos of pieces it matches, and opens the occasion", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: { "work-id": ["shirt.jpg"] } });
  await render(<Shop />);

  expect(await screen.findByRole("header", { name: "Your occasions" })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole("button", { name: "Shop Work" }));

  expect(screen.getByRole("header", { name: "Work" })).toBeOnTheScreen();
  expect(search).toHaveBeenLastCalledWith(work.filters);
  expect(getOccasionCovers).toHaveBeenLastCalledWith([work]);
});

test("with no occasions yet, Your occasions says how to make one", async () => {
  await render(<Shop />);

  expect(await screen.findByText("Make an occasion, like Work or a wedding, with New occasion below and it appears here.")).toBeOnTheScreen();
});
