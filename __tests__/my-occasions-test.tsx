import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import { MyOccasions } from "@/components/my-occasions";
import { NO_FILTERS } from "@/lib/listings";
import { createPlannedOccasion, deleteOccasion, getOccasionCovers, getOccasions, type Occasion, planOccasion, renameOccasion } from "@/lib/occasions";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/occasions", () => ({
  ...jest.requireActual("@/lib/occasions"),
  getOccasions: jest.fn(),
  createPlannedOccasion: jest.fn(),
  renameOccasion: jest.fn(),
  planOccasion: jest.fn(),
  deleteOccasion: jest.fn(),
  getOccasionCovers: jest.fn(),
}));
jest.mock("@/lib/fitting", () => ({ ...jest.requireActual("@/lib/fitting"), getMyFitting: jest.fn().mockResolvedValue({ ok: true, value: null }) }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const henDo: Occasion = { id: "hen-id", name: "Hen do", filters: NO_FILTERS, brief: "Something pink", looksFor: ["pink dress"] };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [henDo] });
  jest.mocked(renameOccasion).mockResolvedValue({ ok: true, value: null });
  jest.mocked(planOccasion).mockResolvedValue({ ok: true, value: ["heels"] });
  jest.mocked(deleteOccasion).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: { "hen-id": ["a.jpg", "b.jpg", "c.jpg"] } });
});

test("my occasions show as cards with what I'm looking for, and tapping one opens it in the Shop", async () => {
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [{ ...henDo, brief: "Something pink, heels, nothing short" }] });
  await render(<MyOccasions />);

  expect(await screen.findByText("Something pink · heels · nothing short")).toBeOnTheScreen();
  await waitFor(() => expect(getOccasionCovers).toHaveBeenCalled());
  await fireEvent.press(screen.getByRole("button", { name: "Shop Hen do" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/shop", params: { occasion: "hen-id" } });
});

test("I can rename an occasion and change what I'm looking for, which plans its search again", async () => {
  await render(<MyOccasions />);

  await fireEvent.press(await screen.findByRole("button", { name: "Edit Hen do" }));
  expect(screen.getByLabelText("What are you looking for?")).toHaveDisplayValue("Something pink");
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Bea’s hen do");
  await fireEvent.changeText(screen.getByLabelText("What are you looking for?"), "Heels I can dance in");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));

  expect(renameOccasion).toHaveBeenCalledWith("hen-id", "Bea’s hen do");
  expect(planOccasion).toHaveBeenCalledWith("hen-id", "Heels I can dance in");
  expect(await screen.findByText("Heels I can dance in")).toBeOnTheScreen();
});

test("editing only the name doesn't plan the search again", async () => {
  await render(<MyOccasions />);

  await fireEvent.press(await screen.findByRole("button", { name: "Edit Hen do" }));
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Hen weekend");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(renameOccasion).toHaveBeenCalledWith("hen-id", "Hen weekend"));
  expect(planOccasion).not.toHaveBeenCalled();
});

test("deleting an occasion asks first", async () => {
  await render(<MyOccasions />);

  await fireEvent.press(await screen.findByRole("button", { name: "Delete Hen do" }));
  expect(deleteOccasion).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Yes, delete" }));

  expect(deleteOccasion).toHaveBeenCalledWith("hen-id");
  await waitFor(() => expect(screen.queryByText("Hen do")).toBeNull());
});

test("I can make a new occasion here too", async () => {
  const cycling: Occasion = { id: "c-id", name: "Cycling weekend", filters: NO_FILTERS, brief: "", looksFor: ["jersey"] };
  jest.mocked(createPlannedOccasion).mockResolvedValue({ ok: true, value: { occasion: cycling, planError: null } });
  await render(<MyOccasions />);

  await fireEvent.press(await screen.findByRole("button", { name: "+ New occasion" }));
  await fireEvent.changeText(screen.getByLabelText("Occasion name"), "Cycling weekend");
  await fireEvent.press(screen.getByRole("button", { name: "Create occasion" }));

  expect(createPlannedOccasion).toHaveBeenCalledWith("Cycling weekend", NO_FILTERS, "");
  expect(await screen.findByText("Cycling weekend")).toBeOnTheScreen();
});
