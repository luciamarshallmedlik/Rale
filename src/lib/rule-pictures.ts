import { type AssetPhoto, type FittingAnswers, LOOKS, type Picture, STEPS } from "@/lib/fitting";
import type { RuleGroup, StyleRule } from "@/lib/rules";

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

const isPhoto = (picture: Picture | undefined): picture is AssetPhoto =>
  picture !== null && picture !== undefined && !(typeof picture === "object" && "colour" in picture);

const QUESTIONS = STEPS.flatMap((step) => step.questions);

// Which Fitting questions picture each group, when its rules don't name anything with a photo.
const GROUP_QUESTIONS: Partial<Record<RuleGroup, (id: string) => boolean>> = {
  Fits: (id) => id.startsWith("shape_"),
  Materials: (id) => id === "fabrics",
  Patterns: (id) => id === "patterns",
  Occasions: (id) => id === "occasions",
};

/** The looks I liked in Your Fitting. */
export function likedLooks(answers: FittingAnswers): AssetPhoto[] {
  return LOOKS.filter((_, index) => answers[`look_${index + 1}`]?.includes("Like"));
}

function pickedPhotos(answers: FittingAnswers, matches: (id: string) => boolean): AssetPhoto[] {
  return QUESTIONS.filter((question) => matches(question.id))
    .flatMap((question) => (answers[question.id] ?? []).map((option) => question.images?.[question.options.indexOf(option)]))
    .filter(isPhoto);
}

/**
 * W4: the photos on a group's card in the Rules overview, as in the prototype. Photos of what its rules name
 * come first, then what I picked for that part of Your Fitting (the looks I liked, for Styles).
 */
export function groupPhotos(group: RuleGroup, rules: StyleRule[], answers: FittingAnswers): AssetPhoto[] {
  const fromRules = rules.map(rulePicture).filter(isPhoto);
  return [...new Set([...fromRules, ...fittingPhotos(group, answers)])];
}

/** What I picked for a group's part of Your Fitting: the looks I liked, for Styles. */
export function fittingPhotos(group: RuleGroup, answers: FittingAnswers): AssetPhoto[] {
  const matches = GROUP_QUESTIONS[group];
  return group === "Styles" ? likedLooks(answers) : matches ? pickedPhotos(answers, matches) : [];
}

/**
 * W4: the pictures beside a rule on its group's page, joined with "+" as in the prototype: its own picture, then
 * up to three of the group's Fitting photos, a different pair for each rule.
 */
export function rulePictures(rule: StyleRule, index: number, photos: AssetPhoto[]): Picture[] {
  const own = rulePicture(rule);
  const extra = photos.length === 0 ? [] : [0, 1].map((step) => photos[(index * 2 + step) % photos.length]);
  return [...new Set([...(own === null ? [] : [own]), ...extra])].slice(0, 3);
}
