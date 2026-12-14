import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Home from "@/app/(app)/index";
import { creatorsIn, type FeedItem, getFeed } from "@/lib/feed";
import { getOccasionCovers, getOccasions } from "@/lib/occasions";
import type { PostSummary } from "@/lib/posts";
import { getMyFitting, skipFitting } from "@/lib/fitting";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/feed", () => ({ ...jest.requireActual("@/lib/feed"), getFeed: jest.fn() }));
jest.mock("@/lib/occasions", () => ({ ...jest.requireActual("@/lib/occasions"), getOccasions: jest.fn(), getOccasionCovers: jest.fn() }));
jest.mock("@/lib/campaigns", () => ({ ...jest.requireActual("@/lib/campaigns"), getRunningCampaign: jest.fn().mockResolvedValue({ ok: true, value: null }) }));
jest.mock("@/lib/saved", () => ({ useSavedIds: () => ({ savedIds: new Set<string>(), toggleSave: jest.fn(), error: null }) }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://listings.test/${path}` }));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), postPhotoUrl: (path: string) => `https://posts.test/${path}` }));
jest.mock("@/lib/fitting", () => ({ getMyFitting: jest.fn(), skipFitting: jest.fn() }));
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
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: {} });
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: "2026-12-14T10:00:00Z", skippedAt: null } });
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

test("someone who hasn't taken the Fitting is invited, and Not now hides the invitation", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: null });
  jest.mocked(skipFitting).mockResolvedValue({ ok: true, value: null });
  await render(<Home />);

  expect(await screen.findByRole("header", { name: "The Fitting" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Start" }));
  expect(router.push).toHaveBeenCalledWith("/fitting");

  await fireEvent.press(screen.getByRole("button", { name: "Not now" }));
  expect(skipFitting).toHaveBeenCalled();
  expect(screen.queryByRole("header", { name: "The Fitting" })).toBeNull();
});

test("someone who finished or skipped the Fitting isn't asked again", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: null, skippedAt: "2026-12-14T10:00:00Z" } });
  await render(<Home />);

  await screen.findByText("Nothing here yet. Check back soon.");
  expect(screen.queryByRole("header", { name: "The Fitting" })).toBeNull();
});

test("Home fetches photos for each occasion, and the Shop button and Explore creators open their pages", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [post("1", hattie)] });
  jest.mocked(getOccasions).mockResolvedValue({
    ok: true,
    value: [{ id: "work-id", name: "Work", filters: jest.requireActual("@/lib/listings").NO_FILTERS }],
  });
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: { "work-id": ["shirt.jpg", "blazer.jpg"] } });
  await render(<Home />);

  await screen.findByRole("link", { name: "Work" });
  expect(getOccasionCovers).toHaveBeenCalledWith([expect.objectContaining({ id: "work-id" })]);

  await fireEvent.press(screen.getByRole("link", { name: "Shop" }));
  expect(router.push).toHaveBeenCalledWith("/shop");
  await fireEvent.press(screen.getByRole("link", { name: "Explore creators" }));
  expect(router.push).toHaveBeenCalledWith("/inspiration");
});

test("with no occasions yet, Home says how to make one", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Home />);

  expect(await screen.findByText("Save a search in the Shop as an occasion, like Work or a wedding, and it appears here.")).toBeOnTheScreen();
});
