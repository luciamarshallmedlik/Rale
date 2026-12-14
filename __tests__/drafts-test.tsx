import { act, fireEvent, render, screen } from "@testing-library/react-native";

import Drafts from "@/app/drafts";
import { requestAiDraft } from "@/lib/ai-drafts";
import { confirmDraft, deleteListing, type Draft, getDrafts } from "@/lib/drafts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/drafts", () => ({
  ...jest.requireActual("@/lib/drafts"),
  getDrafts: jest.fn(),
  confirmDraft: jest.fn(),
  deleteListing: jest.fn(),
}));
jest.mock("@/lib/ai-drafts", () => ({ ...jest.requireActual("@/lib/ai-drafts"), requestAiDraft: jest.fn() }));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const ready: Draft = {
  id: "ready-id",
  status: "draft",
  ai_status: "drafted",
  title: "Green silk wrap dress",
  brand_id: 5,
  category: "Dresses",
  size: "10",
  colours: ["Green"],
  fabric: "Silk",
  condition: "Excellent",
  description: "",
  price_pence: 4500,
  delivery_speeds: ["standard"],
  front_photo_path: "u1/a_front.jpg",
  back_photo_path: "u1/a_back.jpg",
  no_change_of_mind_return: false,
  brand_tag: null,
  brand: { name: "Ganni", is_banned: false },
};
const empty: Draft = {
  ...ready,
  id: "empty-id",
  title: "",
  brand_id: null,
  category: null,
  size: null,
  condition: null,
  price_pence: null,
  delivery_speeds: [],
  brand: null,
};
const banned: Draft = { ...ready, id: "banned-id", title: "Logo tee", brand: { name: "Check brand", is_banned: true } };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getDrafts).mockResolvedValue({ ok: true, value: [ready, empty, banned] });
});

test("I see every draft, how many are left, and what each still needs", async () => {
  await render(<Drafts />);

  expect(await screen.findByText("3 drafts left to check")).toBeOnTheScreen();
  expect(screen.getByText("Green silk wrap dress")).toBeOnTheScreen();
  expect(screen.getByText("Add this")).toBeOnTheScreen();
  expect(screen.getByText("Title, Brand, Category, Size, Condition, Price, Delivery")).toBeOnTheScreen();
  expect(screen.getByText("Change the brand: RALE doesn't allow it")).toBeOnTheScreen();
});

test("only complete drafts with an allowed brand are listed", async () => {
  jest.mocked(confirmDraft).mockResolvedValue({ ok: true, value: null });
  await render(<Drafts />);

  await fireEvent.press(await screen.findByRole("button", { name: "List 1 ready piece" }));

  expect(confirmDraft).toHaveBeenCalledTimes(1);
  expect(confirmDraft).toHaveBeenCalledWith("ready-id");
  expect(await screen.findByText("1 piece listed")).toBeOnTheScreen();
});

test("removing a draft asks first, then deletes it", async () => {
  jest.mocked(deleteListing).mockResolvedValue({ ok: true, value: null });
  await render(<Drafts />);

  await fireEvent.press(await screen.findByRole("button", { name: "Remove Green silk wrap dress" }));
  expect(deleteListing).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Delete" }));

  expect(deleteListing).toHaveBeenCalledWith("ready-id");
  expect(await screen.findByText("2 drafts left to check")).toBeOnTheScreen();
});

test("while the AI is still filling in a piece, I see that, and it's asked to carry on", async () => {
  jest.useFakeTimers();
  const drafting: Draft = { ...empty, id: "drafting-id", ai_status: "pending" };
  jest.mocked(getDrafts).mockResolvedValue({ ok: true, value: [drafting] });
  await render(<Drafts />);

  expect(await screen.findByText("Filling in the details")).toBeOnTheScreen();
  expect(requestAiDraft).toHaveBeenCalledWith("drafting-id");

  jest.mocked(getDrafts).mockResolvedValue({ ok: true, value: [{ ...drafting, ai_status: "drafted", title: "Green silk wrap dress" }] });
  await act(() => jest.advanceTimersByTimeAsync(4000));

  expect(screen.getByText("Green silk wrap dress")).toBeOnTheScreen();
  expect(screen.queryByText("Filling in the details")).toBeNull();
  jest.useRealTimers();
});
