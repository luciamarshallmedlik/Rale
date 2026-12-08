import { fireEvent, render, screen } from "@testing-library/react-native";

import Shop from "@/app/(app)/shop";
import { getShopOptions, type ListingSummary, NO_FILTERS, searchShop } from "@/lib/listings";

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

jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  searchShop: jest.fn(),
  getShopOptions: jest.fn(),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/saved", () => ({ useSavedIds: () => ({ savedIds: new Set(), toggleSave: jest.fn(), error: null }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const search = jest.mocked(searchShop);
const options = jest.mocked(getShopOptions);

beforeEach(() => {
  jest.clearAllMocks();
});

test("the Shop shows each piece with its price, size and fastest delivery", async () => {
  search.mockResolvedValue({ ok: true, value: [blouse] });
  await render(<Shop />);

  expect(await screen.findByText("Frill collar pink blouse")).toBeOnTheScreen();
  expect(screen.getByText("£10")).toBeOnTheScreen();
  expect(screen.getByText("Size 12 · Next day")).toBeOnTheScreen();
  expect(search).toHaveBeenCalledWith(NO_FILTERS);
});

test("searching looks for the words I typed", async () => {
  search.mockResolvedValue({ ok: true, value: [blouse] });
  await render(<Shop />);

  await fireEvent.changeText(screen.getByLabelText("Search the Shop"), "pink blouse");
  await fireEvent(screen.getByLabelText("Search the Shop"), "submitEditing");

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, query: "pink blouse" });
});

test("filters combine and apply together when I show results", async () => {
  search.mockResolvedValue({ ok: true, value: [blouse] });
  options.mockResolvedValue({
    ok: true,
    value: { sizes: ["12"], colours: ["Pink"], conditions: ["Excellent"], brands: [{ id: 4, name: "COS" }] },
  });
  await render(<Shop />);

  await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Brands/ }));
  await fireEvent.press(screen.getByRole("button", { name: "12" }));
  await fireEvent.press(screen.getByRole("button", { name: "COS" }));
  await fireEvent.press(screen.getByRole("button", { name: "Show results" }));

  expect(search).toHaveBeenLastCalledWith({ ...NO_FILTERS, soldBy: "brands", sizes: ["12"], brandIds: [4] });
  expect(await screen.findByRole("button", { name: "Filters (3)" })).toBeOnTheScreen();
});

test("no results says so and offers to clear my filters", async () => {
  search.mockResolvedValue({ ok: true, value: [] });
  await render(<Shop />);
  await fireEvent.changeText(screen.getByLabelText("Search the Shop"), "zebra");
  await fireEvent(screen.getByLabelText("Search the Shop"), "submitEditing");

  expect(await screen.findByText("Nothing matches that yet")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));

  expect(search).toHaveBeenLastCalledWith(NO_FILTERS);
  expect(screen.getByLabelText("Search the Shop")).toHaveDisplayValue("");
});

test("a failed search shows a clear message", async () => {
  search.mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Shop />);

  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load this. Check your connection and try again.");
});
