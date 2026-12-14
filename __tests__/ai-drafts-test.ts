import { requestAiDraft } from "@/lib/ai-drafts";

const mockInvoke = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } } }));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test("pieces are drafted a few at a time, each asked for once", async () => {
  const finish: (() => void)[] = [];
  mockInvoke.mockImplementation(() => new Promise((resolve) => finish.push(() => resolve({ error: null }))));

  ["a", "b", "c", "d", "a"].forEach(requestAiDraft);
  expect(mockInvoke).toHaveBeenCalledTimes(3);
  expect(mockInvoke).toHaveBeenCalledWith("draft-listing", { body: { listing_id: "a" } });

  finish[0]();
  await flush();
  expect(mockInvoke).toHaveBeenCalledTimes(4);
  expect(mockInvoke).toHaveBeenLastCalledWith("draft-listing", { body: { listing_id: "d" } });

  finish.slice(1).forEach((done) => done());
  await flush();
});

test("if asking fails, the piece can be asked for again", async () => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  mockInvoke.mockReset().mockResolvedValue({ error: new Error("offline") });

  requestAiDraft("e");
  await flush();
  requestAiDraft("e");

  expect(mockInvoke).toHaveBeenCalledTimes(2);
});
