import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import Inspiration from "@/app/(app)/inspiration";
import { creatorsIn, type FeedItem, getFeed, searchInspiration } from "@/lib/feed";
import { getOccasionCovers, getOccasions, type Occasion } from "@/lib/occasions";
import { getSharedPieces } from "@/lib/wardrobe";
import { getMyFitting, skipFitting } from "@/lib/fitting";
import { NO_FILTERS, searchShop, type ShopListing } from "@/lib/listings";
import { getLinkedListings } from "@/lib/posts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/feed", () => {
  const actual = jest.requireActual("@/lib/feed");
  const getFeed = jest.fn();
  // For you is the getFeed sample, with the extras asked for its creators, as the real one does.
  const getForYouAlongside = jest.fn(async (myId: string | undefined, alongside: (ids: string[]) => Promise<{ ok: boolean; value?: unknown; message?: string }>) => {
    const feed = await getFeed("for_you", myId);
    if (!feed.ok) {
      return feed;
    }
    const extra = await alongside(actual.creatorsIn(feed.value, myId).map((creator: { id: string }) => creator.id));
    return extra.ok ? { ok: true, value: { feed: feed.value, alongside: extra.value } } : extra;
  });
  return { ...actual, getFeed, getForYouAlongside, searchInspiration: jest.fn() };
});
jest.mock("@/lib/occasions", () => ({ ...jest.requireActual("@/lib/occasions"), getOccasions: jest.fn(), getOccasionCovers: jest.fn(), createPlannedOccasion: jest.fn() }));
jest.mock("@/lib/wardrobe", () => ({ ...jest.requireActual("@/lib/wardrobe"), getSharedPieces: jest.fn() }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}`, searchShop: jest.fn() }));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), postPhotoUrl: (path: string) => `https://posts.test/${path}`, getLinkedListings: jest.fn() }));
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
const ama = { id: "ama-id", username: "ama", display_name: "Ama Owusu", avatar_path: null, style_tags: [] };
const linen: FeedItem = {
  type: "post",
  post: { id: "l1", kind: "article", title: "Linen for the office", caption: "", body: "", style_tags: [], published_at: "2026-12-12T10:00:00Z", author: ama, post_media: [], post_videos: null },
};
const guide: FeedItem = {
  type: "post",
  post: { id: "g1", kind: "guide", title: "Knitwear gifting guide", caption: "", body: "", style_tags: [], published_at: "2026-12-12T10:00:00Z", author, post_media: [], post_videos: null },
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: "2026-12-14T10:00:00Z", skippedAt: null } });
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getOccasionCovers).mockResolvedValue({ ok: true, value: {} });
  jest.mocked(getSharedPieces).mockResolvedValue({ ok: true, value: [] });
});

test("For you is a row for each creator: their name opens their page, and their posts follow", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, linen, guide] });
  await render(<Inspiration />);

  expect(await screen.findByText("Investment pieces")).toBeOnTheScreen();
  expect(getFeed).toHaveBeenCalledWith("for_you", "me");
  expect(getSharedPieces).toHaveBeenCalledWith(["hattie-id", "ama-id"]);
  expect(screen.getByLabelText("Hattie Blake")).toHaveTextContent(/Investment pieces.*Knitwear gifting guide/);
  expect(screen.getByLabelText("Ama Owusu")).toHaveTextContent(/Linen for the office/);

  await fireEvent.press(screen.getByRole("link", { name: "Open Hattie Blake’s page" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/profile/[username]", params: { username: "hattie", id: "hattie-id" } });
});

test("a creator's shared pieces show as a card in their row, which opens their page", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, guide] });
  jest.mocked(getSharedPieces).mockResolvedValue({ ok: true, value: [{ id: "p1", ownerId: "hattie-id", photoUrl: null, colours: [], fabric: "" }] });
  await render(<Inspiration />);

  await fireEvent.press(await screen.findByRole("link", { name: "Pieces from Hattie Blake’s wardrobe" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/profile/[username]", params: { username: "hattie", id: "hattie-id" } });
});

test("like the Shop, choosing an occasion runs its Shop search and leads with creators whose posts link to what it finds, then More for you", async () => {
  const blouse: ShopListing = { id: "l9", title: "Silk blouse", price_pence: 2000, size: "10", delivery_speeds: [], front_photo_path: null, status: "live", category: "Tops", colours: [], fabric: "Silk", brand_id: null };
  const office: Occasion = { id: "work", name: "Interview", filters: { ...NO_FILTERS, sizes: ["10"] }, brief: "", looksFor: ["blouse"] };
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, linen] });
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [office] });
  jest.mocked(searchShop).mockResolvedValue({ ok: true, value: [blouse] });
  jest.mocked(getLinkedListings).mockResolvedValue({ ok: true, value: new Map([["l1", ["l9"]]]) });
  await render(<Inspiration />);
  await screen.findByText("Linen for the office");
  const order = () => screen.getAllByRole("link", { name: /^Open .*’s page$/ }).map((link) => link.props.accessibilityLabel);
  expect(order()).toEqual(["Open Hattie Blake’s page", "Open Ama Owusu’s page"]);

  await fireEvent.press(screen.getByRole("button", { name: "Interview" }));
  expect(searchShop).toHaveBeenCalledWith(office.filters, ["blouse"]);
  await waitFor(() => expect(order()).toEqual(["Open Ama Owusu’s page", "Open Hattie Blake’s page"]));
  expect(screen.getByText("More for you")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "All" }));
  expect(order()).toEqual(["Open Hattie Blake’s page", "Open Ama Owusu’s page"]);
});

test("an occasion nothing matches says so and still shows For you, and one whose search fails shows the error", async () => {
  const party: Occasion = { id: "party", name: "Hen do", filters: NO_FILTERS, brief: "", looksFor: [] };
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [party] });
  jest.mocked(searchShop).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getLinkedListings).mockResolvedValue({ ok: true, value: new Map() });
  await render(<Inspiration />);
  await screen.findByText("Investment pieces");

  await fireEvent.press(screen.getByRole("button", { name: "Hen do" }));
  expect(await screen.findByText("Nothing for Hen do yet. Here’s more for you.")).toBeOnTheScreen();
  expect(screen.getByText("Investment pieces")).toBeOnTheScreen();

  jest.mocked(searchShop).mockResolvedValue({ ok: false, message: "We couldn't load the shop. Try again." });
  await fireEvent.press(screen.getByRole("button", { name: "All" }));
  await fireEvent.press(screen.getByRole("button", { name: "Hen do" }));
  expect(await screen.findByText("We couldn't load the shop. Try again.")).toBeOnTheScreen();
  expect(screen.queryByText("Nothing for Hen do yet. Here’s more for you.")).toBeNull();
});

test("the top of Inspiration offers to sell my wardrobe in one upload, then my occasions, then For you and Saved", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  await fireEvent.press(screen.getByRole("link", { name: "Sell your wardrobe in one upload" }));
  expect(router.push).toHaveBeenCalledWith("/sell");
  expect(await screen.findByRole("button", { name: "All", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "New occasion" })).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "For you", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "Saved" })).toBeOnTheScreen();
});

test("Inspiration's occasion tiles have no arrow to open them in my wardrobe", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [{ id: "work", name: "Office days", filters: NO_FILTERS, brief: "", looksFor: [] }] });
  await render(<Inspiration />);

  expect(await screen.findByRole("button", { name: "Office days" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /in your wardrobe$/ })).toBeNull();
});

test("like the Shop, Inspiration shows the occasion's name over a search, which finds posts and goes back to For you when cleared", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  jest.mocked(searchInspiration).mockResolvedValue({ ok: true, value: [linen] });
  await render(<Inspiration />);
  await screen.findByText("Investment pieces");
  expect(screen.getByRole("header", { name: "All" })).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("Search"), " linen ");
  await fireEvent(screen.getByLabelText("Search"), "submitEditing");
  expect(searchInspiration).toHaveBeenCalledWith("linen");
  expect(await screen.findByText("Linen for the office")).toBeOnTheScreen();
  expect(screen.queryByText("Investment pieces")).toBeNull();

  await fireEvent.changeText(screen.getByLabelText("Search"), "");
  expect(await screen.findByText("Investment pieces")).toBeOnTheScreen();
});

test("a search that finds nothing says so", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  jest.mocked(searchInspiration).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);
  await screen.findByText("Investment pieces");

  await fireEvent.changeText(screen.getByLabelText("Search"), "velvet");
  await fireEvent(screen.getByLabelText("Search"), "submitEditing");
  expect(await screen.findByText("Nothing matches “velvet” yet")).toBeOnTheScreen();
});

test("there's no Following tab or filter by type any more", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article] });
  await render(<Inspiration />);
  await screen.findByText("Investment pieces");

  expect(screen.queryByRole("tab", { name: "Following" })).toBeNull();
  for (const label of ["Images", "Long form", "Shorts", "Articles", "Guides"]) {
    expect(screen.queryByRole("button", { name: label })).toBeNull();
  }
});

test("Saved shows the posts I've saved, or says there are none", async () => {
  jest.mocked(getFeed).mockImplementation(async (tab) => ({ ok: true, value: tab === "saved" ? [guide] : [article] }));
  await render(<Inspiration />);
  await screen.findByText("Investment pieces");

  await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
  expect(getFeed).toHaveBeenLastCalledWith("saved", "me");
  expect(await screen.findByText("Knitwear gifting guide")).toBeOnTheScreen();
  expect(screen.queryByText("Investment pieces")).toBeNull();

  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await fireEvent.press(screen.getByRole("tab", { name: "For you" }));
  await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
  expect(await screen.findByText("Nothing saved here yet")).toBeOnTheScreen();
});

test("a feed that fails to load says so", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Inspiration />);

  expect(await screen.findByText("We couldn't load this. Check your connection and try again.")).toBeOnTheScreen();
});

test("my own posts don't get a row", async () => {
  const me = { ...author, id: "me", username: "me", display_name: "Me Myself" };
  const mine: FeedItem = { type: "post", post: { ...article.post, id: "m1", author: me } };
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, mine] });
  await render(<Inspiration />);

  expect(await screen.findByRole("link", { name: "Open Hattie Blake’s page" })).toBeOnTheScreen();
  expect(screen.queryByRole("link", { name: "Open Me Myself’s page" })).toBeNull();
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

  test("Your Fitting isn't on Inspiration; it's at the top of the Wardrobe", async () => {
    jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: null });
    await render(<Inspiration />);

    await screen.findByText("Nothing here yet. Check back soon.");
    expect(screen.queryByRole("header", { name: "Your Fitting" })).toBeNull();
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
  expect(screen.queryByRole("tab", { name: "Your uploads" })).toBeNull();
});

test("a link with ?tab=saved opens Inspiration on Saved", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  mockParams = { tab: "saved" };
  await render(<Inspiration />);
  expect(await screen.findByRole("tab", { name: "Saved", selected: true })).toBeOnTheScreen();
  mockParams = {};
});
