import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Creators from "@/app/(app)/creators";
import { getCreators } from "@/lib/creators";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/creators", () => ({ ...jest.requireActual("@/lib/creators"), getCreators: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const creator = (id: string, display_name: string, username: string) => ({ id, username, display_name, avatar_path: null, style_tags: [] });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getCreators).mockResolvedValue({
    ok: true,
    value: [creator("a", "Ama Owusu", "ama"), creator("h", "Hattie Blake", "hattie"), creator("z", "Zofia Nowak", "zofia")],
  });
});

test("lists every creator, and the search at the top narrows them by name or username", async () => {
  await render(<Creators />);

  expect(await screen.findByRole("link", { name: "Ama Owusu" })).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "Zofia Nowak" })).toBeOnTheScreen();
  expect(getCreators).toHaveBeenCalledWith("me");

  await fireEvent.changeText(screen.getByLabelText("Search creators"), "hat");
  expect(screen.getByRole("link", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(screen.queryByRole("link", { name: "Ama Owusu" })).toBeNull();

  await fireEvent.changeText(screen.getByLabelText("Search creators"), "@zofia");
  expect(screen.getByRole("link", { name: "Zofia Nowak" })).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("Search creators"), "nobody");
  expect(screen.getByText("No creators match that search.")).toBeOnTheScreen();
});

test("tapping a creator opens their page", async () => {
  await render(<Creators />);

  await fireEvent.press(await screen.findByRole("link", { name: "Hattie Blake" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/profile/[username]", params: { username: "hattie", id: "h" } });
});

test("if creators can't load, it says so", async () => {
  jest.mocked(getCreators).mockResolvedValue({ ok: false, message: "We couldn't load creators. Check your connection and try again." });
  await render(<Creators />);

  expect(await screen.findByText("We couldn't load creators. Check your connection and try again.")).toBeOnTheScreen();
});
