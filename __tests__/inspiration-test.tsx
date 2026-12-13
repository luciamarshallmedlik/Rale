import { fireEvent, render, screen } from "@testing-library/react-native";

import Inspiration from "@/app/(app)/inspiration";
import { type FeedItem, getFeed } from "@/lib/feed";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/feed", () => ({ ...jest.requireActual("@/lib/feed"), getFeed: jest.fn() }));
jest.mock("@/lib/saved", () => ({ useSavedIds: () => ({ savedIds: new Set<string>(), toggleSave: jest.fn(), error: null }) }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), postPhotoUrl: (path: string) => `https://posts.test/${path}` }));
jest.mock("@/lib/campaigns", () => ({ ...jest.requireActual("@/lib/campaigns"), getRunningCampaign: jest.fn().mockResolvedValue({ ok: true, value: null }) }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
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
const piece: FeedItem = {
  type: "listing",
  listing: { id: "l1", title: "Linen shirt", price_pence: 2400, size: "M", delivery_speeds: ["standard"], front_photo_path: null, status: "live" },
};

test("For you mixes posts and pieces, and filters narrow it down", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [article, piece, guide] });
  await render(<Inspiration />);

  expect(await screen.findByText("Investment pieces")).toBeOnTheScreen();
  expect(screen.getByText("Linen shirt")).toBeOnTheScreen();
  expect(getFeed).toHaveBeenCalledWith("for_you", "me");

  await fireEvent.press(screen.getByRole("button", { name: "Guides" }));
  expect(screen.getByText("Knitwear gifting guide")).toBeOnTheScreen();
  expect(screen.queryByText("Investment pieces")).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Pieces" }));
  expect(screen.getByText("Linen shirt")).toBeOnTheScreen();
  expect(screen.queryByText("Knitwear gifting guide")).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Shorts" }));
  expect(screen.getByText("Nothing of this kind here yet.")).toBeOnTheScreen();
});

test("each tab loads its own feed", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: true, value: [] });
  await render(<Inspiration />);

  await fireEvent.press(await screen.findByRole("tab", { name: "Following" }));
  expect(getFeed).toHaveBeenLastCalledWith("following", "me");
  expect(await screen.findByText("Follow people to see their posts and pieces here.")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
  expect(getFeed).toHaveBeenLastCalledWith("saved", "me");
});

test("a feed that fails to load says so", async () => {
  jest.mocked(getFeed).mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Inspiration />);

  expect(await screen.findByText("We couldn't load this. Check your connection and try again.")).toBeOnTheScreen();
});
