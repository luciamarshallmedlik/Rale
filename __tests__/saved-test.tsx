import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useSavedIds } from "@/lib/saved";

const mockInsert = jest.fn();

jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
      insert: mockInsert,
    }),
  },
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("expo-router", () => ({ useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]) }));

beforeEach(() => {
  jest.clearAllMocks();
});

test("saving a piece marks it saved straight away", async () => {
  mockInsert.mockResolvedValue({ error: null });
  const { result } = await renderHook(() => useSavedIds());

  await act(() => result.current.toggleSave("blouse-id"));

  expect(result.current.savedIds.has("blouse-id")).toBe(true);
  expect(mockInsert).toHaveBeenCalledWith({ user_id: "u1", listing_id: "blouse-id" });
});

test("if saving fails the piece goes back to unsaved and I'm told why", async () => {
  mockInsert.mockResolvedValue({ error: { code: "42501", message: "permission denied" } });
  const { result } = await renderHook(() => useSavedIds());

  await act(() => result.current.toggleSave("blouse-id"));

  await waitFor(() => expect(result.current.error).toBe("We couldn't update your saved pieces. Try again."));
  expect(result.current.savedIds.has("blouse-id")).toBe(false);
});
