import { type Picture, STEPS } from "@/lib/fitting";
import type { StyleRule } from "@/lib/rules";

// Every Fitting option that has a photo, longest name first so "Clashing stripes" wins over "Stripes".
const PHOTOS = STEPS.flatMap((step) => step.questions)
  .flatMap((question) => (question.images ?? []).map((picture, index) => ({ name: question.options[index] ?? "", picture })))
  .filter(({ name, picture }) => name !== "" && picture !== null && !(typeof picture === "object" && "colour" in picture))
  .sort((a, b) => b.name.length - a.name.length);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * W4 and W6: what a rule shows as. Its colour if it has one, else the photo of a Fitting option it names
 * ("Classic checks" shows the check photo), else null, for a tile with the rule's words.
 */
export function rulePicture(rule: StyleRule): Picture {
  if (rule.swatch) {
    return { colour: rule.swatch };
  }
  const match = PHOTOS.find(({ name }) => new RegExp(`\\b${escape(name)}`, "i").test(rule.body));
  return match?.picture ?? null;
}
