import { render, screen, within } from "@testing-library/react-native";

import { FeedGrid } from "@/components/feed-grid";
import type { FeedItem } from "@/lib/feed";
import type { PostSummary } from "@/lib/posts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const post = (id: string, kind: PostSummary["kind"], title: string): FeedItem => ({
  type: "post",
  post: {
    id,
    kind,
    title,
    caption: "",
    body: "Words",
    style_tags: [],
    published_at: "2026-12-12T10:00:00Z",
    author: null,
    post_media: [],
    post_videos: null,
  },
});

test("on a phone a long video takes the whole row, while other posts share two columns", async () => {
  await render(
    <FeedGrid
      items={[post("a1", "article", "Investment pieces"), post("g1", "guide", "Gifting guide"), post("v1", "long_video", "Shop with me"), post("a2", "article", "Mohair")]}
      savedIds={new Set()}
      onToggleSave={() => undefined}
    />,
  );

  expect(within(screen.getByTestId("whole-row")).getByRole("link", { name: "Shop with me" })).toBeOnTheScreen();
  const [first, second, afterVideo] = screen.getAllByTestId("column");
  expect(within(first).getByRole("link", { name: "Investment pieces" })).toBeOnTheScreen();
  expect(within(second).getByRole("link", { name: "Gifting guide" })).toBeOnTheScreen();
  expect(within(afterVideo).getByRole("link", { name: "Mohair" })).toBeOnTheScreen();
});
