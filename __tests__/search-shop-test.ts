import { NO_FILTERS, searchShop } from "@/lib/listings";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

test("each keyword in my search must match, so keywords narrow the results", async () => {
  mockRpc.mockReturnValue({ select: () => Promise.resolve({ data: [], error: null }) });

  await searchShop({ ...NO_FILTERS, query: "flat shoes, linen" });

  expect(mockRpc).toHaveBeenCalledWith("search_shop", expect.objectContaining({ p_query: "flat shoes linen" }));
});
