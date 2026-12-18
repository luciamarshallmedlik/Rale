import { getFeed, getForYouAlongside, searchInspiration } from "@/lib/feed";
import { supabase } from "@/lib/supabase";

const post = { id: "p1", kind: "article", title: "Why I only knit with mohair", caption: "", body: "", style_tags: [], published_at: "2026-12-12T10:00:00Z", author: null, post_media: [], post_videos: null };

jest.mock("@/lib/supabase", () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

function postsTable() {
  const query = { select: jest.fn(), in: jest.fn(), single: jest.fn() };
  query.select.mockReturnValue(query);
  query.in.mockResolvedValue({ data: [post], error: null });
  query.single.mockResolvedValue({ data: { taste: 1, following: 3, popularity: 1, recency: 4, skip: 1, recency_half_life_hours: 72 }, error: null });
  return query;
}

beforeEach(() => {
  jest.mocked(supabase.from).mockImplementation(() => postsTable() as never);
});

test("For you leaves out pieces for sale, even when they rank", async () => {
  jest.mocked(supabase.rpc).mockImplementation((name: string) => {
    const rows =
      name === "feed_candidates"
        ? [
            { kind: "listing", id: "l1", tags: [], published_at: "2026-12-13T10:00:00Z", likes_this_week: 50, followed: true },
            { kind: "post", id: "p1", tags: [], published_at: "2026-12-12T10:00:00Z", likes_this_week: 0, followed: false },
          ]
        : [];
    return Promise.resolve({ data: rows, error: null }) as never;
  });

  const feed = await getFeed("for_you", "me");

  expect(feed).toEqual({ ok: true, value: [{ type: "post", post }] });
  expect(supabase.from).not.toHaveBeenCalledWith("listings");
});

test("searching Inspiration looks for posts, not pieces", async () => {
  jest.mocked(supabase.rpc).mockImplementation((name: string) => Promise.resolve({ data: name === "search_posts" ? ["p1"] : [], error: null }) as never);

  expect(await searchInspiration("mohair")).toEqual({ ok: true, value: [{ type: "post", post }] });
  expect(supabase.rpc).not.toHaveBeenCalledWith("search_shop", expect.anything());
});

test("For you asks for what kinds of post I engage with", async () => {
  jest.mocked(supabase.rpc).mockImplementation(() => Promise.resolve({ data: [], error: null }) as never);

  await getFeed("for_you", "me");

  expect(supabase.rpc).toHaveBeenCalledWith("my_kind_taste");
});

test("For you asks for its creators' extras at the same time as the posts, not after them", async () => {
  jest.mocked(supabase.rpc).mockImplementation((name: string) => {
    const rows =
      name === "feed_candidates"
        ? [
            { kind: "post", id: "p1", author_id: "hattie", tags: [], published_at: "2026-12-12T10:00:00Z", likes_this_week: 0, followed: false },
            { kind: "post", id: "p2", author_id: "me", tags: [], published_at: "2026-12-11T10:00:00Z", likes_this_week: 0, followed: false },
          ]
        : [];
    return Promise.resolve({ data: rows, error: null }) as never;
  });
  let postsAsked = false;
  jest.mocked(supabase.from).mockImplementation(() => {
    const query = postsTable();
    query.in.mockImplementation(() => {
      postsAsked = true;
      return new Promise(() => undefined);
    });
    return query as never;
  });
  const alongside = jest.fn(() => Promise.resolve({ ok: true as const, value: "pieces" }));

  void getForYouAlongside("me", alongside);
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(postsAsked).toBe(true);
  expect(alongside).toHaveBeenCalledWith(["hattie"]);
});
