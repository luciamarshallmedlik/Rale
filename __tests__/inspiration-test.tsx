import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Inspiration from "@/app/(app)/inspiration";
import { creatorsIn, type FeedItem, getFeed, searchInspiration } from "@/lib/feed";
import { getMyFitting, skipFitting } from "@/lib/fitting";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/feed", () => ({
  ...jest.requireActual("@/lib/feed"),
  getFeed: jest.fn(),
  searchInspiration: jest.fn(),
}));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), postPhotoUrl: (path: string) => `https://posts.test/${path}` }));
jest.mock("@/lib/campaigns", () => ({ ...jest.requireActual("@/lib/campaigns"), getRunningCampaign: jest.fn().mockResolvedValue({ ok: true, value: null }) }));
jest.mock("@/lib/fitting", () => ({ getMyFitting: jest.fn(), skipFitting: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
let mockParams: { tab?: string } = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const author = { id: "hattie-id", username: "hattie", display_name: "Hattie Blake", avatar_path: null, style_tags: ["Knitwear"] };
const article: FeedItem = {
  type: "post",
  post: { id: "a1", kind: "article", title: "Investment pieces", caption: "", body: "Buy less.", style_tags: [], published_at: "2026-12-12T10:00:00Z", author, post_media: [], post_videos: null },
};
const guide: FeedItem = {
  type: "post",
  post: { id: "g1", kind: "guide", title: "Knitwear gifting guide", caption: "", body: "", style_tags: [], published_at: "2026-12-12T10:00:00Z", author, post_media: [], post_videos: null },
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: "2026-12-14T10:00:00Z", skippedAt: null } });
});

test("For you shows posts, filters narrow them by type, and there's no filter for pieces", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, guide] });
  await render(<Inspiration />);

  expect(await screen.findByText("Investment pieces")).toBeOnTheScreen();
  expect(getFeed).toHaveBeenCalledWith("for_you", "me");
  for (const label of ["All", "Images", "Long form", "Shorts", "Audio", "Articles", "Guides"]) {
    expect(screen.getByRole("button", { name: label })).toBeOnTheScreen();
  }
  expect(screen.queryByRole("button", { name: "Pieces" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Guides" }));
  expect(screen.getByText("Knitwear gifting guide")).toBeOnTheScreen();
  expect(screen.queryByText("Investment pieces")).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Shorts" }));
  expect(screen.getByText("Nothing of this kind here yet.")).toBeOnTheScreen();
});

test("each tab loads its own feed", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  await fireEvent.press(await screen.findByRole("tab", { name: "Following" }));
  expect(getFeed).toHaveBeenLastCalledWith("following", "me");
  expect(await screen.findByText("Follow people to see their posts here.")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
  expect(getFeed).toHaveBeenLastCalledWith("saved", "me");
});

test("a feed that fails to load says so", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Inspiration />);

  expect(await screen.findByText("We couldn't load this. Check your connection and try again.")).toBeOnTheScreen();
});

test("Creators shows the authors of the top For you posts, leaving me out, and opens the full list of creators", async () => {
  const me = { ...author, id: "me", username: "me", display_name: "Me Myself" };
  const mine: FeedItem = { type: "post", post: { ...article.post, id: "m1", author: me } };
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, mine, guide] });
  await render(<Inspiration />);

  expect(await screen.findByRole("header", { name: "Creators" })).toBeOnTheScreen();
  expect(screen.queryByText("for you")).toBeNull();
  expect(screen.getAllByRole("link", { name: "Hattie Blake" })).toHaveLength(1);
  expect(screen.queryByRole("link", { name: "Me Myself" })).toBeNull();
  expect(screen.queryByLabelText("Search creators")).toBeNull();

  await fireEvent.press(screen.getByRole("link", { name: "All creators" }));
  expect(router.push).toHaveBeenCalledWith("/creators");
});

test("with no posts yet, there's no Creators row", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  expect(await screen.findByText("Nothing here yet. Check back soon.")).toBeOnTheScreen();
  expect(screen.queryByRole("header", { name: "Creators" })).toBeNull();
});

test("searching Inspiration finds posts, and clearing goes back to the feed", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  jest.mocked(searchInspiration).mockResolvedValue({ ok: true, value: [guide] });
  await render(<Inspiration />);
  expect(await screen.findByText("Investment pieces")).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("Search inspiration"), " knitwear ");
  await fireEvent(screen.getByLabelText("Search inspiration"), "submitEditing");

  expect(searchInspiration).toHaveBeenCalledWith("knitwear");
  expect(await screen.findByText("Knitwear gifting guide")).toBeOnTheScreen();
  expect(screen.getByText("Results for “knitwear”")).toBeOnTheScreen();
  expect(screen.queryByText("Investment pieces")).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
  expect(await screen.findByText("Investment pieces")).toBeOnTheScreen();
});

test("a search with no results says so", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  jest.mocked(searchInspiration).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  await fireEvent.changeText(screen.getByLabelText("Search inspiration"), "velvet");
  await fireEvent(screen.getByLabelText("Search inspiration"), "submitEditing");

  expect(await screen.findByText("Nothing matches that search yet.")).toBeOnTheScreen();
});

describe("Inspiration is where the app opens", () => {
  beforeEach(() => {
    jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  });

  test("it shows the RALE logo and a way to reach settings", async () => {
    await render(<Inspiration />);

    expect(screen.getByRole("header", { name: "RALE" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Settings" })).toBeOnTheScreen();
    await screen.findByText("Nothing here yet. Check back soon.");
  });

  test("The Fitting isn't on Inspiration; it's at the top of the Wardrobe", async () => {
    jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: null });
    await render(<Inspiration />);

    await screen.findByText("Nothing here yet. Check back soon.");
    expect(screen.queryByRole("header", { name: "The Fitting" })).toBeNull();
  });
});

test("creators for you come from the top of For you, once each, without me", () => {
  const person = (id: string, name: string) => ({ id, username: id, display_name: name, avatar_path: null, style_tags: [] });
  const by = (id: string, who: ReturnType<typeof person>): FeedItem => ({ type: "post", post: { ...article.post, id, author: who } });
  const hattie = person("hattie", "Hattie Blake");
  const feed = [by("1", hattie), by("2", person("me", "Me")), by("3", hattie), by("4", person("ama", "Ama Owusu"))];

  expect(creatorsIn(feed, "me").map((creator) => creator.display_name)).toEqual(["Hattie Blake", "Ama Owusu"]);
});

test("Inspiration's top bar has no Sell or New post button: Sell is in the bottom bar", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  await screen.findByText("Nothing here yet. Check back soon.");
  expect(screen.queryByRole("button", { name: "Sell" })).toBeNull();
  expect(screen.queryByText("New post")).toBeNull();
});

test("For you, Following and Your uploads sit between the search and Creators", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  await render(<Inspiration />);

  await screen.findByRole("header", { name: "Creators" });
  const order = screen.toJSON() ? JSON.stringify(screen.toJSON()) : "";
  const search = order.indexOf("Search inspiration");
  const forYou = order.indexOf('"For you"');
  const creators = order.indexOf('"Creators"');
  expect(search).toBeLessThan(forYou);
  expect(forYou).toBeLessThan(creators);
});

test("Creators shows on For you and Following, but not on Your uploads or Saved", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, guide] });
  await render(<Inspiration />);
  expect(await screen.findByRole("header", { name: "Creators" })).toBeOnTheScreen();

  for (const tab of ["Your uploads", "Saved"]) {
    await fireEvent.press(screen.getByRole("tab", { name: tab }));
    expect(screen.queryByRole("header", { name: "Creators" })).toBeNull();
  }
  await fireEvent.press(screen.getByRole("tab", { name: "Following" }));
  expect(await screen.findByRole("header", { name: "Creators" })).toBeOnTheScreen();
});

test("Your uploads has a New post button; the other tabs don't", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  await render(<Inspiration />);
  await screen.findByRole("header", { name: "Creators" });
  expect(screen.queryByRole("button", { name: "New post" })).toBeNull();

  await fireEvent.press(screen.getByRole("tab", { name: "Your uploads" }));
  await fireEvent.press(await screen.findByRole("button", { name: "New post" }));

  expect(router.push).toHaveBeenCalledWith("/new-post");
});

test("an empty Your uploads shows only the New post button, with no empty message", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  await fireEvent.press(screen.getByRole("tab", { name: "Your uploads" }));

  expect(await screen.findByRole("button", { name: "New post" })).toBeOnTheScreen();
  expect(screen.queryByText("Your posts will appear here.")).toBeNull();
});

test("a link with ?tab=saved opens Inspiration on Saved", async () => {
  mockParams = { tab: "saved" };
  await render(<Inspiration />);
  expect(await screen.findByRole("tab", { name: "Saved", selected: true })).toBeOnTheScreen();
  mockParams = {};
});
