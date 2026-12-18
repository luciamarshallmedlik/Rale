import { NO_FILTERS, searchShop } from "@/lib/listings";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

test("each keyword in my search must match, so keywords narrow the results", async () => {
  mockRpc.mockReturnValue({ select: () => Promise.resolve({ data: [], error: null }) });

  await searchShop({ ...NO_FILTERS, query: "flat shoes, linen" });

  expect(mockRpc).toHaveBeenCalledWith("search_shop", expect.objectContaining({ p_query: "flat shoes linen" }));
});

const blouse = { id: "l1", title: "Silk blouse" };

test("the same search asked for twice at once goes to the server once, and both get the pieces", async () => {
  mockRpc.mockClear().mockReturnValue({ select: () => Promise.resolve({ data: [blouse], error: null }) });

  const [first, second] = await Promise.all([searchShop({ ...NO_FILTERS, query: "silk" }), searchShop({ ...NO_FILTERS, query: "silk" })]);

  expect(mockRpc).toHaveBeenCalledTimes(1);
  expect(first).toEqual({ ok: true, value: [blouse] });
  expect(second).toEqual({ ok: true, value: [blouse] });
});

test("a search is reused for a few seconds, then asked for again so new pieces show", async () => {
  const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
  mockRpc.mockClear().mockReturnValue({ select: () => Promise.resolve({ data: [blouse], error: null }) });

  await searchShop({ ...NO_FILTERS, query: "wool" });
  await searchShop({ ...NO_FILTERS, query: "wool" });
  expect(mockRpc).toHaveBeenCalledTimes(1);

  now.mockReturnValue(1_000_000 + 60_000);
  await searchShop({ ...NO_FILTERS, query: "wool" });
  expect(mockRpc).toHaveBeenCalledTimes(2);
  now.mockRestore();
});

test("a search that failed is tried again next time", async () => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  mockRpc.mockClear().mockReturnValue({ select: () => Promise.resolve({ data: null, error: { message: "offline" } }) });
  expect((await searchShop({ ...NO_FILTERS, query: "linen dress" })).ok).toBe(false);

  mockRpc.mockReturnValue({ select: () => Promise.resolve({ data: [blouse], error: null }) });
  expect(await searchShop({ ...NO_FILTERS, query: "linen dress" })).toEqual({ ok: true, value: [blouse] });
  expect(mockRpc).toHaveBeenCalledTimes(2);
});
