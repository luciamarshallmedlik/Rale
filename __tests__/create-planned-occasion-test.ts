import { NO_FILTERS } from "@/lib/listings";
import { createPlannedOccasion, PLAN_FAILED } from "@/lib/occasions";
import { supabase } from "@/lib/supabase";

const row = {
  id: "c-id", name: "Cycling weekend", brief: "Light layers", looks_for: [], query: "", sold_by: "everyone", sizes: [],
  min_price_pence: null, max_price_pence: null, colours: [], fabrics: [], brand_ids: [], conditions: [], delivery_speeds: [],
};
const mockSingle = jest.fn();
const mockInvoke = jest.fn();

jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({ insert: () => ({ select: () => ({ single: () => mockSingle() }) }) }),
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  mockSingle.mockResolvedValue({ data: row, error: null });
});

test("a new occasion is made, then Claude's search terms are added to it", async () => {
  mockInvoke.mockResolvedValue({ data: { looksFor: ["jersey", "gilet"] }, error: null });

  const result = await createPlannedOccasion("Cycling weekend", NO_FILTERS, "Light layers");

  expect(mockInvoke).toHaveBeenCalledWith("plan-occasion", { body: { occasionId: "c-id", brief: "Light layers" } });
  expect(result).toEqual({ ok: true, value: { occasion: expect.objectContaining({ id: "c-id", looksFor: ["jersey", "gilet"] }), planError: null } });
});

test("if only the planning fails, the occasion is still made and says why", async () => {
  mockInvoke.mockResolvedValue({ data: null, error: new Error("down") });

  const result = await createPlannedOccasion("Cycling weekend", NO_FILTERS, "Light layers");

  expect(result).toEqual({ ok: true, value: { occasion: expect.objectContaining({ id: "c-id", looksFor: [] }), planError: PLAN_FAILED } });
});

test("if the occasion can't be made, nothing is planned", async () => {
  mockSingle.mockResolvedValue({ data: null, error: { code: "23505", message: "duplicate" } });

  const result = await createPlannedOccasion("Cycling weekend", NO_FILTERS, "");

  expect(result).toEqual({ ok: false, message: "You already have an occasion with that name." });
  expect(mockInvoke).not.toHaveBeenCalled();
  expect(supabase.functions.invoke).toBeDefined();
});
