import type { Result } from "@/lib/listings";
import { POST_SUMMARY_COLUMNS, type PostSummary } from "@/lib/posts";
import { supabase } from "@/lib/supabase";

export const TEXTURES = ["Knit", "Fluffy", "Sheen", "Crisp", "Sheer", "Structured", "Soft"] as const;
export const SHAPES = ["Shoulders", "Waist", "Length", "Sleeves", "Volume", "Neckline"] as const;

export type ReferenceAnswers = {
  likesColour: boolean;
  colours: string[];
  likesTexture: boolean;
  textures: string[];
  likesShape: boolean;
  shapes: string[];
};

const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** P6: saves a post to my References with what I like about it. */
export async function saveToReferences(myId: string, postId: string, answers: ReferenceAnswers): Promise<Result<null>> {
  const { error } = await supabase.from("saved_posts").insert({
    user_id: myId,
    post_id: postId,
    likes_colour: answers.likesColour,
    colours: answers.likesColour ? answers.colours : [],
    likes_texture: answers.likesTexture,
    textures: answers.likesTexture ? answers.textures : [],
    likes_shape: answers.likesShape,
    shapes: answers.likesShape ? answers.shapes : [],
  });
  if (error && error.code !== "23505") {
    console.error("Saving to References failed", error);
    return { ok: false, message: "We couldn't save that. Try again." };
  }
  return { ok: true, value: null };
}

export async function removeFromReferences(myId: string, postId: string): Promise<Result<null>> {
  const { error } = await supabase.from("saved_posts").delete().eq("user_id", myId).eq("post_id", postId);
  if (error) {
    console.error("Removing from References failed", error);
    return { ok: false, message: "We couldn't remove that. Try again." };
  }
  return { ok: true, value: null };
}

export async function isInReferences(myId: string, postId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.from("saved_posts").select("post_id").eq("user_id", myId).eq("post_id", postId).maybeSingle();
  if (error) {
    console.error("Checking References failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data !== null };
}

export type Reference = { post: PostSummary; answers: ReferenceAnswers };

/** Newest first, with what I said I like about each. Posts that were removed or deleted drop out, because the posts policy hides them. */
export async function getReferenceCards(myId: string): Promise<Result<Reference[]>> {
  const { data, error } = await supabase
    .from("saved_posts")
    .select(`created_at, likes_colour, colours, likes_texture, textures, likes_shape, shapes, post:posts (${POST_SUMMARY_COLUMNS})`)
    .eq("user_id", myId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading References failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return {
    ok: true,
    value: data.flatMap((row) =>
      row.post
        ? [
            {
              post: row.post,
              answers: {
                likesColour: row.likes_colour,
                colours: row.colours,
                likesTexture: row.likes_texture,
                textures: row.textures,
                likesShape: row.likes_shape,
                shapes: row.shapes,
              },
            },
          ]
        : [],
    ),
  };
}

export async function getReferences(myId: string): Promise<Result<PostSummary[]>> {
  const cards = await getReferenceCards(myId);
  return cards.ok ? { ok: true, value: cards.value.map((card) => card.post) } : cards;
}

/** "You like these colours and knit, soft texture." */
export function referenceSummary(answers: ReferenceAnswers): string {
  const bits: string[] = [];
  if (answers.likesColour) {
    bits.push(answers.colours.length ? answers.colours.join(", ").toLowerCase() : "the colour");
  }
  if (answers.likesTexture) {
    bits.push(answers.textures.length ? `${answers.textures.join(", ").toLowerCase()} texture` : "the texture");
  }
  if (answers.likesShape) {
    bits.push(answers.shapes.length ? `the ${answers.shapes.join(", ").toLowerCase()}` : "the shape");
  }
  return `You like ${bits.join(" and ")}.`;
}
