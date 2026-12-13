import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Home from "@/app/(app)/index";
import { creatorsIn, type FeedItem, getFeed } from "@/lib/feed";
import { getOccasions } from "@/lib/occasions";
import type { PostSummary } from "@/lib/posts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/feed", () => ({ ...jest.requireActual("@/lib/feed"), getFeed: jest.fn() }));
jest.mock("@/lib/occasions", () => ({ ...jest.requireActual("@/lib/occasions"), getOccasions: jest.fn() }));
jest.mock("@/lib/campaigns", () => ({ ...jest.requireActual("@/lib/campaigns"), getRunningCampaign: jest.fn().mockResolvedValue({ ok: true, value: null }) }));
jest.mock("@/lib/saved", () => ({ useSavedIds: () => ({ savedIds: new Set<string>(), toggleSave: jest.fn(), error: null }) }));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), postPhotoUrl: (path: string) => `https://posts.test/${path}` }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const person = (id: string, name: string, tag: string) => ({ id, username: id, display_name: name, avatar_path: null, style_tags: [tag] });
const post = (id: string, author: PostSummary["author"]): FeedItem => ({
  type: "post",
  post: { id, kind: "article", title: `Post ${id}`, caption: "", body: "", style_tags: [], published_at: "2026-12-12T10:00:00Z", author, post_media: [], post_videos: null },
});
const hattie = person("hattie", "Hattie Blake", "Knitwear");
const ama = person("ama", "Ama Owusu", "Tonal");

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [] });
});

test("home screen shows the RALE logo and a way to reach settings", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Home />);

  expect(screen.getByRole("header", { name: "RALE" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Settings" })).toBeOnTheScreen();
  await screen.findByText("Nothing here yet. Check back soon.");
});

test("creators for you come from the top of For you, once each, without me", () => {
  const me = person("me", "Me", "Denim");
  const feed = [post("1", hattie), post("2", me), post("3", hattie), post("4", ama)];

  expect(creatorsIn(feed, "me").map((creator) => creator.display_name)).toEqual(["Hattie Blake", "Ama Owusu"]);
});

test("Home shows creators for you, my occasions and a taste of Inspiration", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [post("1", hattie), post("2", ama)] });
  jest.mocked(getOccasions).mockResolvedValue({
    ok: true,
    value: [{ id: "work-id", name: "Work", filters: jest.requireActual("@/lib/listings").NO_FILTERS }],
  });
  await render(<Home />);

  expect(await screen.findByRole("link", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(screen.getByText("Knitwear")).toBeOnTheScreen();
  expect(screen.getByText("Post 2")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("link", { name: "Hattie Blake" }));
  expect(router.push).toHaveBeenCalledWith("/profile/hattie");
  await fireEvent.press(screen.getByRole("link", { name: "Work" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/shop", params: { occasion: "work-id" } });
  await fireEvent.press(screen.getByRole("link", { name: "See all" }));
  expect(router.push).toHaveBeenCalledWith("/inspiration");
});

test("Home says when it can't load", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Home />);

  expect(await screen.findByText("We couldn't load this. Check your connection and try again.")).toBeOnTheScreen();
});
