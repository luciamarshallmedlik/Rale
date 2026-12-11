// P3: the automated check every post goes through before it's public. Claude looks at the photos and the words
// against RALE's community rules and says whether the post can go up. Anything unclear is held for a person.
// Plain TypeScript with no Deno or npm imports, so the app's tests can cover it. index.ts makes the call.
export const CHECK_MODEL = "claude-opus-5-5";

export type CheckResult = { allowed: boolean; reason: string };

export const CHECK_SYSTEM = `You check posts on RALE, a London secondhand fashion app, before they go public. People post outfit photos,
styling articles and shopping guides. Most posts are fine: fashion, bodies in clothes, swimwear and underwear worn as
fashion, art and everyday life are all allowed.

Hold a post (allowed: false) only if it clearly shows or says any of these:
- Nudity or sexual content, or anything sexualising someone who looks under 18
- Graphic violence, gore, self harm or suicide encouragement
- Hate or harassment aimed at people for who they are, or threats
- Weapons, drugs or other illegal goods for sale or glorified
- Counterfeit goods presented as genuine, or promoting fakes
- Scams, spam, or asking people to pay or talk outside RALE
- Someone else's private details (addresses, phone numbers, ID documents)

If you're unsure, hold it: a person will look. The reason is for RALE's moderators, one short sentence in plain
English. When allowed is true, the reason is "Passed".`;

export const CHECK_SCHEMA = {
  type: "object",
  properties: {
    allowed: { type: "boolean" },
    reason: { type: "string" },
  },
  required: ["allowed", "reason"],
  additionalProperties: false,
};

export type CheckReply = { stop_reason: string | null; content: { type: string; text?: string }[] };

/** Reads Claude's answer. A refusal means the content itself was a problem, so a person looks at it. */
export function readVerdict(reply: CheckReply): CheckResult {
  if (reply.stop_reason === "refusal") {
    return { allowed: false, reason: "The automated check refused to look at this post." };
  }
  if (reply.stop_reason !== "end_turn") {
    throw new Error(`The check stopped early: ${reply.stop_reason}`);
  }
  const answer = reply.content.find((block) => block.type === "text")?.text;
  const parsed: unknown = answer ? JSON.parse(answer) : null;
  const allowed = typeof parsed === "object" && parsed !== null ? Reflect.get(parsed, "allowed") : undefined;
  const reason = typeof parsed === "object" && parsed !== null ? Reflect.get(parsed, "reason") : undefined;
  if (typeof allowed !== "boolean" || typeof reason !== "string") {
    throw new Error("The check's answer wasn't in the expected shape");
  }
  return { allowed, reason };
}

export function postWords(text: string): string {
  return `The post's words:\n<post>\n${text || "(no words)"}\n</post>`;
}
