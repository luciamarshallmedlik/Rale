import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import EditDraft from "@/app/draft/[id]";
import { confirmDraft, type Draft, getDraft, getDraftOptions, saveDraft } from "@/lib/drafts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/drafts", () => ({
  ...jest.requireActual("@/lib/drafts"),
  getDraft: jest.fn(),
  getDraftOptions: jest.fn(),
  saveDraft: jest.fn(),
  confirmDraft: jest.fn(),
  deleteDraft: jest.fn(),
}));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: "draft-id" }) }));

const draft: Draft = {
  id: "draft-id",
  title: "Green silk wrap dress",
  brand_id: null,
  category: "Dresses",
  size: "10",
  colours: [],
  fabric: "",
  condition: "Excellent",
  description: "",
  price_pence: null,
  delivery_speeds: [],
  front_photo_path: "u1/a_front.jpg",
  back_photo_path: "u1/a_back.jpg",
  brand: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getDraft).mockResolvedValue({ ok: true, value: draft });
  jest.mocked(getDraftOptions).mockResolvedValue({
    ok: true,
    value: {
      categories: ["Dresses", "Tops"],
      sizes: ["10", "12"],
      colours: ["Green", "Black"],
      conditions: ["Excellent", "Good"],
      brands: [
        { id: 5, name: "Ganni", is_banned: false },
        { id: 9, name: "Check brand", is_banned: true },
      ],
    },
  });
  jest.mocked(saveDraft).mockResolvedValue({ ok: true, value: null });
  jest.mocked(confirmDraft).mockResolvedValue({ ok: true, value: null });
});

test("empty fields are marked Add this, and the draft can't be confirmed until they're filled in", async () => {
  await render(<EditDraft />);

  expect(await screen.findByText("Add brand, price, delivery to list this piece.")).toBeOnTheScreen();
  expect(screen.getAllByText("Add this").length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Confirm and list" })).toBeDisabled();
});

test("a banned brand can't be chosen, and I see why", async () => {
  await render(<EditDraft />);

  await fireEvent.press(await screen.findByRole("button", { name: "Check brand" }));

  expect(screen.getByText("RALE doesn't allow listings from Check brand. Choose another brand.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Check brand" })).not.toBeSelected();
});

test("once everything is filled in, I can confirm and the piece is listed", async () => {
  await render(<EditDraft />);

  await fireEvent.press(await screen.findByRole("button", { name: "Ganni" }));
  await fireEvent.changeText(screen.getByLabelText("Price, £"), "45.50");
  await fireEvent.press(screen.getByRole("button", { name: "Standard" }));
  await fireEvent.press(screen.getByRole("button", { name: "Confirm and list" }));

  expect(saveDraft).toHaveBeenCalledWith(
    "draft-id",
    expect.objectContaining({ brand_id: 5, price_pence: 4550, delivery_speeds: ["standard"] }),
  );
  expect(confirmDraft).toHaveBeenCalledWith("draft-id");
  expect(router.back).toHaveBeenCalled();
});

test("a price that isn't pounds and pence from £1 to £10,000 is explained", async () => {
  await render(<EditDraft />);

  await fireEvent.changeText(await screen.findByLabelText("Price, £"), "0.50");

  expect(screen.getByText("Enter a price in pounds and pence, from £1 to £10,000.")).toBeOnTheScreen();
});

test("same day delivery isn't offered until a London collection address exists", async () => {
  await render(<EditDraft />);

  expect(await screen.findByRole("button", { name: "Next day" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Same day" })).toBeNull();
});
