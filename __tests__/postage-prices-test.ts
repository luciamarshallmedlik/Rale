import { getPostagePrices } from "@/lib/listings";

jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () =>
        Promise.resolve({
          data: [
            { speed: "same_day", price_pence: 799 },
            { speed: "next_day", price_pence: 499 },
            { speed: "standard", price_pence: 350 },
          ],
          error: null,
        }),
    }),
  },
}));

test("same day has no fixed price to show: CitySprint quotes it for the buyer's address at review", async () => {
  expect(await getPostagePrices()).toEqual({ ok: true, value: { next_day: 499, standard: 350 } });
});
