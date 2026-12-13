export type SpokenCommand = "photo" | "next" | "finished";

const COMMANDS: Record<string, SpokenCommand> = { photo: "photo", next: "next", finished: "finished" };
const ENDS_WITH_COMMAND = /\b(photo|next|finished)[.!]?\s*$/i;

/** The command the seller just said ("Photo", "Next" or "Finished"), if their words end with one. */
export function spokenCommand(text: string): SpokenCommand | null {
  const match = ENDS_WITH_COMMAND.exec(text);
  return match ? (COMMANDS[match[1].toLowerCase()] ?? null) : null;
}

/** The words before a command, so the command itself isn't saved with the piece. */
export function withoutCommand(text: string): string {
  return text.replace(ENDS_WITH_COMMAND, "").replace(/[\s,.]+$/, "").trim();
}

export function joinSpeech(earlier: string, later: string): string {
  return [earlier.trim(), later.trim()].filter(Boolean).join(" ");
}

export const DETAILS = ["Brand", "Size", "Condition", "Colour", "Fabric", "Price"] as const;
export type Detail = (typeof DETAILS)[number];
/** W2: filming my own wardrobe needs no size, condition or price. */
export const WARDROBE_DETAILS: readonly Detail[] = ["Brand", "Colour", "Fabric"];

const CONDITION_WORDS = /\b(condition|new with tags|tags|excellent|very good|good|worn|used)\b/i;
const COLOUR_WORDS =
  /\b(colou?r|black|white|cream|grey|gray|red|pink|orange|yellow|green|blue|navy|purple|lilac|brown|beige|camel|gold|silver|metallic|multi)\b/i;
const FABRIC_WORDS =
  /\b(fabric|cotton|wool|silk|linen|cashmere|denim|leather|suede|polyester|viscose|nylon|mohair|velvet|satin|knit|merino|lyocell|acrylic)\b/i;
const PRICE_WORDS = /(£\s?\d|\b\d+\s?(pounds?|quid)\b|\bprice\b)/i;
const SIZE_WORDS = /\b(size|xxs|xs|small|medium|large|xl|xxl|one size|uk ?\d{1,2})\b/i;

/** Which details the seller has mentioned so far, so the prompts can clear as they speak. A best guess, never saved. */
export function mentionedDetails(text: string, brandNames: string[]): Set<Detail> {
  const said = text.toLowerCase();
  const mentioned = new Set<Detail>();
  if (/\bbrand\b|unbranded/.test(said) || brandNames.some((name) => said.includes(name.toLowerCase()))) {
    mentioned.add("Brand");
  }
  if (SIZE_WORDS.test(said)) mentioned.add("Size");
  if (CONDITION_WORDS.test(said)) mentioned.add("Condition");
  if (COLOUR_WORDS.test(said)) mentioned.add("Colour");
  if (FABRIC_WORDS.test(said)) mentioned.add("Fabric");
  if (PRICE_WORDS.test(said)) mentioned.add("Price");
  return mentioned;
}

/** "You haven't said the size and price yet…", or null when every detail has been mentioned. */
export function missingDetailsMessage(mentioned: Set<Detail>, details: readonly Detail[] = DETAILS): string | null {
  const missing = details.filter((detail) => !mentioned.has(detail)).map((detail) => detail.toLowerCase());
  if (missing.length === 0) {
    return null;
  }
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
  return `You haven't said the ${list} yet. Say ${missing.length === 1 ? "it" : "them"} now, or say “Next” again to carry on.`;
}
