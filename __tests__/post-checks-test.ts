import { readVerdict } from "../supabase/functions/posts/check";
import { readPost } from "../supabase/functions/posts/request";

const ME = "11111111-1111-4111-8111-111111111111";
const LISTING = "22222222-2222-4222-8222-222222222222";

describe("the automated check's answer", () => {
  test("a pass publishes, a fail holds with the reason", () => {
    expect(readVerdict({ stop_reason: "end_turn", content: [{ type: "text", text: '{"allowed":true,"reason":"Passed"}' }] })).toEqual({
      allowed: true,
      reason: "Passed",
    });
    expect(
      readVerdict({ stop_reason: "end_turn", content: [{ type: "text", text: '{"allowed":false,"reason":"Shows a knife for sale"}' }] }),
    ).toEqual({ allowed: false, reason: "Shows a knife for sale" });
  });

  test("a refusal holds the post for a person", () => {
    expect(readVerdict({ stop_reason: "refusal", content: [] }).allowed).toBe(false);
  });

  test("a cut off or malformed answer is an error, so the post is held rather than published", () => {
    expect(() => readVerdict({ stop_reason: "max_tokens", content: [] })).toThrow();
    expect(() => readVerdict({ stop_reason: "end_turn", content: [{ type: "text", text: '{"allowed":"yes"}' }] })).toThrow();
  });
});

describe("checking a post before it's saved", () => {
  test("a photo post with my photos, a listing and tags is accepted", () => {
    const post = readPost(
      { kind: "images", caption: " New in ", photo_paths: [`${ME}/a.jpg`], listing_ids: [LISTING], style_tags: ["Knitwear"] },
      ME,
    );
    expect(post).toMatchObject({ kind: "images", caption: "New in", photo_paths: [`${ME}/a.jpg`], listing_ids: [LISTING] });
  });

  test("someone else's photos are refused", () => {
    expect(readPost({ kind: "images", photo_paths: ["someone-else/a.jpg"] }, ME)).toBe("Add up to 10 photos.");
  });

  test("video and audio aren't open yet", () => {
    expect(readPost({ kind: "short_video" }, ME)).toMatch(/coming soon/);
  });

  test("an article needs a title and text, and a guide needs a title and a section", () => {
    expect(readPost({ kind: "article", title: "Hi" }, ME)).toBe("An article needs a title and some text.");
    expect(readPost({ kind: "guide", title: "Gifts" }, ME)).toBe("A guide needs a title and at least one section.");
    expect(readPost({ kind: "guide", title: "Gifts", sections: [{ heading: "" }] }, ME)).toBe(
      "Give every section a heading of up to 120 characters.",
    );
  });

  test("too much is refused", () => {
    expect(readPost({ kind: "article", title: "T", body: "x".repeat(20001) }, ME)).toBe("Keep the text to 20,000 characters.");
    expect(readPost({ kind: "images", photo_paths: [`${ME}/a.jpg`], style_tags: Array(11).fill("Tag") }, ME)).toBe("Add up to 10 style tags.");
  });
});
