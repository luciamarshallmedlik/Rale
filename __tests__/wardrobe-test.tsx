import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Wardrobe from "@/app/(app)/wardrobe";
import { getSavedListings } from "@/lib/saved";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

jest.mock("@/lib/saved", () => ({
  getSavedListings: jest.fn(),
  useSavedIds: () => ({ savedIds: new Set(["blouse-id"]), toggleSave: jest.fn(), error: null }),
}));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

test("Wardrobe → Saved shows the pieces I saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({
    ok: true,
    value: [
      {
        id: "blouse-id",
        title: "Frill collar pink blouse",
        price_pence: 1000,
        size: "12",
        delivery_speeds: ["standard"],
        front_photo_path: "seller/blouse.jpg",
        status: "live",
      },
    ],
  });
  await render(<Wardrobe />);

  expect(await screen.findByText("Frill collar pink blouse")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Unsave Frill collar pink blouse" })).toBeOnTheScreen();
  expect(getSavedListings).toHaveBeenCalledWith("u1");
});

test("Wardrobe → Saved says when nothing is saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  expect(await screen.findByText("Nothing saved here yet")).toBeOnTheScreen();
});

test("Wardrobe has a Purchases button that opens my purchases", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  await fireEvent.press(await screen.findByRole("button", { name: "Purchases" }));

  expect(router.push).toHaveBeenCalledWith("/purchases");
});
