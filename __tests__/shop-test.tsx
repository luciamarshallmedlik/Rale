import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Shop from "@/app/(app)/shop";
import { getShopOptions, NO_FILTERS, type ShopListing, searchShop } from "@/lib/listings";
import { createPlannedOccasion, getOccasionCovers,
  getOccasions, type Occasion, PLAN_FAILED, saveOccasionFilters } from "@/lib/occasions";
import { addOccasionSignal, getOccasionSignals } from "@/lib/occasion-signals";
import { getMyFitting } from "@/lib/fitting";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const blouse: ShopListing = {
  id: "blouse-id",
  title: "Frill collar pink blouse",
  price_pence: 1000,
  size: "12",
  delivery_speeds: ["next_day", "standard"],
  front_photo_path: "seller/blouse.jpg",
  status: "live",
  category: "Tops",
  colours: ["Pink"],
  fabric: "Cotton",
  brand_id: 1,
};

const work: Occasion = { id: "work-id", name: "Work", filters: { ...NO_FILTERS, sizes: ["12"] }, brief: "", looksFor: [] };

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
  createPlannedOccasion: jest.fn(),
  saveOccasionFilters: jest.fn(),
}));
jest.mock("@/lib/occasion-signals", () => ({ getOccasionSignals: jest.fn(), addOccasionSignal: jest.fn() }));
jest.mock("@/lib/saved", () => ({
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
  jest.mocked(getOccasionSignals).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(addOccasionSignal).mockResolvedValue({ ok: true, value: null });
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
  expect(screen.getByRole("button", { name: "All", selected: true })).toBeOnTheScreen();
  expect(screen.queryByRole("header", { name: "All" })).toBeNull();
  expect(search).toHaveBeenCalledWith(NO_FILTERS, []);
});

test("searching looks for the words I typed", async () => {
  await render(<Shop />);

  await fireEvent.changeText(screen.getByLabelText("Search All"), "pink blouse");
  await fireEvent(screen.getByLabelText("Search All"), "submitEditing");

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, query: "pink blouse" }, []);
});

test("in an occasion, searching only narrows the feed; nothing is saved to the occasion", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);
  await fireEvent.press(await screen.findByRole("button", { name: "Work" }));

  await fireEvent.changeText(screen.getByLabelText("Search Work"), "blazer");
  await fireEvent(screen.getByLabelText("Search Work"), "submitEditing");

  expect(search).toHaveBeenLastCalledWith({ ...work.filters, query: "blazer" }, []);
  expect(saveOccasionFilters).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /^Add words/ })).toBeNull();

  await fireEvent.changeText(screen.getByLabelText("Search Work"), "");
  expect(search).toHaveBeenLastCalledWith(work.filters, []);
});

test("filters combine and apply as soon as I choose them", async () => {
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Brands/ }));
  await fireEvent.press(screen.getByRole("button", { name: "12" }));
  await fireEvent.press(screen.getByRole("button", { name: "COS" }));

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, soldBy: "brands", sizes: ["12"], brandIds: [4] }, []);
  expect(screen.getByRole("button", { name: "Filters · 3" })).toBeOnTheScreen();
});

test("choosing a delivery speed shows only pieces that can arrive that fast", async () => {
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "Delivery speed" }));
  await fireEvent.press(screen.getByRole("button", { name: /Same day/ }));

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, deliverySpeeds: ["same_day"] }, []);
  expect(screen.getAllByRole("button", { name: "Same day" }).length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByRole("button", { name: /Standard/ }));
  expect(search).toHaveBeenLastCalledWith(NO_FILTERS, []);
});

test("if nothing matches my search, I see the closest pieces: any of its words first, then the whole feed", async () => {
  search.mockImplementation(async (filters, looksFor = []) => {
    if (filters.query !== "") {
      return { ok: true, value: [] };
    }
    return { ok: true, value: looksFor.includes("blouse") ? [blouse] : [] };
  });
  await render(<Shop />);

  await fireEvent.changeText(screen.getByLabelText("Search All"), "zebra blouses");
  await fireEvent(screen.getByLabelText("Search All"), "submitEditing");

  expect(await screen.findByText("Nothing matches “zebra blouses” exactly, so here are the closest pieces.")).toBeOnTheScreen();
  expect(screen.getByText("Frill collar pink blouse")).toBeOnTheScreen();
  expect(search).toHaveBeenCalledWith(NO_FILTERS, ["zebra", "blouse"]);

  await fireEvent.changeText(screen.getByLabelText("Search All"), "zebra");
  await fireEvent(screen.getByLabelText("Search All"), "submitEditing");
  await waitFor(() => expect(search).toHaveBeenLastCalledWith(NO_FILTERS, []));
});

test("no results says so and offers to clear my filters", async () => {
  search.mockResolvedValue({ ok: true, value: [] });
  await render(<Shop />);
  await fireEvent.changeText(screen.getByLabelText("Search All"), "zebra");
  await fireEvent(screen.getByLabelText("Search All"), "submitEditing");

  expect(await screen.findByText("Nothing matches that yet")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));

  expect(search).toHaveBeenLastCalledWith(NO_FILTERS, []);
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
  expect(search).toHaveBeenLastCalledWith(work.filters, []);
});

test("a link to an occasion opens it", async () => {
  mockParams = { occasion: "work-id" };
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);

  expect(await screen.findByRole("header", { name: "Work" })).toBeOnTheScreen();
  expect(search).toHaveBeenLastCalledWith(work.filters, []);
});

test("I can create an occasion and it opens straight away", async () => {
  jest.mocked(createPlannedOccasion).mockResolvedValue({
    ok: true,
    value: { occasion: { id: "b-id", name: "Bella’s 30th", filters: NO_FILTERS, brief: "", looksFor: [] }, planError: null },
  });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Bella’s 30th");
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  expect(createPlannedOccasion).toHaveBeenCalledWith("Bella’s 30th", NO_FILTERS, "");
  expect(await screen.findByRole("header", { name: "Bella’s 30th" })).toBeOnTheScreen();
});

test("an occasion needs a name, and a duplicate name is explained", async () => {
  jest.mocked(createPlannedOccasion).mockResolvedValue({ ok: false, message: "You already have an occasion with that name." });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Give the occasion a name.");
  expect(createPlannedOccasion).not.toHaveBeenCalled();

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
  expect(search).toHaveBeenLastCalledWith(expected, []);
});

test("there's no way to edit occasions on the Shop, as in the prototype", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);

  expect(await screen.findByRole("button", { name: "Work" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Edit occasions" })).toBeNull();
});

test("the Shop has Delivery speed and Filters, but no My rules or Saved", async () => {
  await render(<Shop />);

  expect(await screen.findByRole("button", { name: "Delivery speed" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Filters" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "My rules" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Saved" })).toBeNull();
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
  jest.mocked(createPlannedOccasion).mockResolvedValue({
    ok: true,
    value: { occasion: { id: "w-id", name: "Weddings", filters: NO_FILTERS, brief: "", looksFor: [] }, planError: null },
  });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  expect(await screen.findByText("It starts with your Fitting colours and fabrics. Change them in Filters.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Weddings" }));
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  const [name, filters] = jest.mocked(createPlannedOccasion).mock.calls[0];
  expect(name).toBe("Weddings");
  expect(filters?.colours).toEqual(expect.arrayContaining(["Blue", "Cream"]));
  expect(filters?.colours).not.toContain("Black");
  expect(filters?.fabrics).toEqual(["Knit"]);
});

test("All and each occasion are photo tiles of pieces they match, and tapping an open occasion goes back to All", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: { all: ["coat.jpg"], "work-id": ["shirt.jpg"] } });
  await render(<Shop />);

  await fireEvent.press(await screen.findByRole("button", { name: "Work" }));
  expect(screen.getByRole("header", { name: "Work" })).toBeOnTheScreen();
  expect(search).toHaveBeenLastCalledWith(work.filters, []);
  expect(getOccasionCovers).toHaveBeenLastCalledWith([expect.objectContaining({ id: "all", filters: NO_FILTERS }), work]);

  await fireEvent.press(screen.getByRole("button", { name: "Work" }));
  expect(screen.getByRole("button", { name: "All", selected: true })).toBeOnTheScreen();
  expect(screen.queryByRole("header", { name: "Work" })).toBeNull();
  expect(screen.getByRole("button", { name: "+ New occasion" })).toBeOnTheScreen();
});

test("a new occasion asks what I'm looking for, with categories to tap, and Claude's search terms find its pieces", async () => {
  const cycling: Occasion = { id: "c-id", name: "Cycling weekend", filters: NO_FILTERS, brief: "Padded shorts, tops", looksFor: [] };
  jest.mocked(createPlannedOccasion).mockResolvedValue({ ok: true, value: { occasion: { ...cycling, looksFor: ["padded shorts", "jersey"] }, planError: null } });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Cycling weekend");
  expect(screen.getByLabelText("Occasion name").props.placeholder).toBe("Office Outfits");
  const brief = screen.getByLabelText("What are you looking for?");
  expect(brief.props.placeholder).toBe("Tailored fits in neutrals");
  expect(screen.queryByText("What are you looking for?")).toBeNull();
  await fireEvent.changeText(brief, "Padded shorts");
  await fireEvent.press(screen.getByRole("button", { name: "Tops" }));
  await fireEvent.press(screen.getByRole("button", { name: "Shoes" }));
  expect(brief).toHaveDisplayValue("Padded shorts, tops, shoes");
  await fireEvent.press(screen.getByRole("button", { name: "Shoes" }));
  expect(brief).toHaveDisplayValue("Padded shorts, tops");
  for (const category of ["Bottoms", "Outerwear"]) {
    expect(screen.getByRole("button", { name: category })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  expect(createPlannedOccasion).toHaveBeenCalledWith("Cycling weekend", NO_FILTERS, "Padded shorts, tops");
  expect(await screen.findByRole("header", { name: "Cycling weekend" })).toBeOnTheScreen();
  await waitFor(() => expect(search).toHaveBeenLastCalledWith(NO_FILTERS, ["padded shorts", "jersey"]));
});

test("if Claude can't plan the occasion, it still opens and says why it shows everything", async () => {
  jest.mocked(createPlannedOccasion).mockResolvedValue({
    ok: true,
    value: { occasion: { id: "h-id", name: "Hen do", filters: NO_FILTERS, brief: "", looksFor: [] }, planError: PLAN_FAILED },
  });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "+ New occasion" }));
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Hen do");
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  expect(await screen.findByRole("header", { name: "Hen do" })).toBeOnTheScreen();
  expect(screen.getByRole("alert")).toHaveTextContent(/^Your occasion is saved, but we couldn’t work out what to look for/);
});

test("inside an occasion I can say More like this or Not for this, and Not for this hides the piece", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);
  expect(screen.queryByRole("button", { name: "More like Frill collar pink blouse" })).toBeNull();

  await fireEvent.press(await screen.findByRole("button", { name: "Work" }));
  await fireEvent.press(await screen.findByRole("button", { name: "More like Frill collar pink blouse" }));
  expect(addOccasionSignal).toHaveBeenCalledWith("work-id", "blouse-id", "more");

  await fireEvent.press(screen.getByRole("button", { name: "Frill collar pink blouse is not for this" }));
  expect(addOccasionSignal).toHaveBeenCalledWith("work-id", "blouse-id", "less");
  expect(screen.queryByText("Frill collar pink blouse")).toBeNull();
});

test("opening a piece inside an occasion teaches that occasion", async () => {
  occasions.mockResolvedValue({ ok: true, value: [work] });
  await render(<Shop />);

  await fireEvent.press(await screen.findByRole("button", { name: "Work" }));
  await fireEvent.press(await screen.findByRole("link", { name: "Frill collar pink blouse, £10" }));

  expect(addOccasionSignal).toHaveBeenCalledWith("work-id", "blouse-id", "opened");
});
