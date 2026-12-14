import { NO_FILTERS, searchShop } from "@/lib/listings";
import { getOccasionCovers } from "@/lib/occasions";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), searchShop: jest.fn() }));

const piece = (id: string, photo: string | null) => ({
  id,
  title: id,
  price_pence: 1000,
  size: "10",
  delivery_speeds: [],
  front_photo_path: photo,
  status: "live" as const,
  category: null,
  colours: [],
  fabric: "",
  brand_id: null,
});

test("an occasion's tile uses the first three photos of pieces it matches, skipping pieces without one", async () => {
  jest.mocked(searchShop).mockResolvedValue({
    ok: true,
    value: [piece("a", "a.jpg"), piece("b", null), piece("c", "c.jpg"), piece("d", "d.jpg"), piece("e", "e.jpg")],
  });

  const covers = await getOccasionCovers([{ id: "work", name: "Work", filters: NO_FILTERS, brief: "", looksFor: [] }]);

  expect(covers).toEqual({ ok: true, value: { work: ["a.jpg", "c.jpg", "d.jpg"] } });
});

test("if the Shop can't be searched, Home hears why", async () => {
  jest.mocked(searchShop).mockResolvedValue({ ok: false, message: "We couldn't load this." });

  expect(await getOccasionCovers([{ id: "work", name: "Work", filters: NO_FILTERS, brief: "", looksFor: [] }])).toEqual({ ok: false, message: "We couldn't load this." });
});
