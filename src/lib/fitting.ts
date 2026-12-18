import { FABRICS, NO_FILTERS, type Result, type ShopFilters } from "@/lib/listings";
import { supabase } from "@/lib/supabase";
import { colourSwatch, nearestColourName } from "@/lib/wardrobe";

/** A bundled photo, as require() gives it: a number on phones, an object with its address on the web. */
export type AssetPhoto = number | { uri: string };

/** What an option shows: a photo, a colour, or null for a photo still to come, which shows as a plain tile with its name. */
export type Picture = AssetPhoto | { colour: string } | null;

/** Each answer is the list of options picked, keyed by question id. */
export type FittingAnswers = Record<string, string[]>;
export type MyFitting = { answers: FittingAnswers; finishedAt: string | null; skippedAt: string | null };

export type Question = {
  id: string;
  heading?: string;
  options: string[];
  /** Pick one. */
  single?: boolean;
  /** Pictures for the options, in the same order. Options after the last picture (like Not sure) are words. */
  images?: Picture[];
  /** A few words under each picture, in the same order. */
  notes?: string[];
  /** Long answers, shown as full width rows rather than pills. */
  rows?: boolean;
  /** A few colours shown with each row, in the same order. */
  swatches?: string[][];
};

export type Step = { chapter: Chapter; title: string; note?: string; questions: Question[]; kind?: "looks" | "palettes" | "keywords" | "film" | "scale" | "groups" };

export const CHAPTERS = ["About you", "Taste", "Colour", "Shape", "Fabric", "Life", "Nevers"] as const;
export type Chapter = (typeof CHAPTERS)[number];

export const NONE = "None of these";
export const NOT_SURE = "Not sure yet";
const OPT_OUT = [NONE, NOT_SURE];
const NEVER_COLOURS = ["Yellow", "Orange", "Pink", "Red", "Green", "Purple", "Brown", "Black", "White", "Beige", "Grey", "Navy"];
const LOOK_REASONS = ["Colour", "Pattern", "Fit", "Fabric", "Mood"];
const MAX_OWN_WORDS = 10;
export const MAX_OWN_COLOURS = 5;

export const LOOKS: AssetPhoto[] = [
  require("../../assets/images/fitting/look-1.jpg"),
  require("../../assets/images/fitting/look-2.jpg"),
  require("../../assets/images/fitting/look-3.jpg"),
  require("../../assets/images/fitting/look-4.jpg"),
  require("../../assets/images/fitting/look-5.jpg"),
  require("../../assets/images/fitting/look-6.jpg"),
];

const PATTERN_PHOTOS: AssetPhoto[] = [
  require("../../assets/images/fitting/pattern-stripes.jpg"),
  require("../../assets/images/fitting/pattern-spots.jpg"),
  require("../../assets/images/fitting/pattern-check.jpg"),
  require("../../assets/images/fitting/pattern-leopard.jpg"),
  require("../../assets/images/fitting/pattern-zebra.jpg"),
  require("../../assets/images/fitting/pattern-sequins.jpg"),
  require("../../assets/images/fitting/pattern-fluffy.jpg"),
  require("../../assets/images/fitting/pattern-crochet.jpg"),
  require("../../assets/images/fitting/pattern-cable-knit.jpg"),
  require("../../assets/images/fitting/pattern-satin-sheen.jpg"),
  require("../../assets/images/fitting/pattern-lace.jpg"),
  require("../../assets/images/fitting/pattern-clashing-stripes.jpg"),
  require("../../assets/images/fitting/pattern-texture-on-texture.jpg"),
  require("../../assets/images/fitting/pattern-brocade-denim.jpg"),
];

const photo = {
  linen: require("../../assets/images/fitting/fabric-linen.jpg"),
  cotton: require("../../assets/images/fitting/fabric-cotton.jpg"),
  denim: require("../../assets/images/fitting/fabric-denim.jpg"),
  wool: require("../../assets/images/fitting/fabric-wool.jpg"),
  cashmere: require("../../assets/images/fitting/fabric-cashmere.jpg"),
  silk: require("../../assets/images/fitting/fabric-silk.jpg"),
  satin: require("../../assets/images/fitting/fabric-satin.jpg"),
  leather: require("../../assets/images/fitting/fabric-leather.jpg"),
  suede: require("../../assets/images/fitting/fabric-suede.jpg"),
  knitwear: require("../../assets/images/fitting/fabric-knitwear.jpg"),
  technical: require("../../assets/images/fitting/fabric-technical.jpg"),
  synthetics: require("../../assets/images/fitting/fabric-synthetics.jpg"),
  mohair: require("../../assets/images/fitting/pattern-fluffy.jpg"),
  velvet: require("../../assets/images/examples/velvet-blazer.jpg"),
};

/** A question whose options are all pictures. Until the founder's photos arrive, each is a plain tile with its name. */
function pictured(question: Question): Question {
  const pictures = question.options.filter((option) => !OPT_OUT.includes(option) && option !== "Not sure").length;
  return { ...question, images: Array.from({ length: pictures }, () => null) };
}

// Fitting colours that aren't on RALE's listing colour list.
const EXTRA_SWATCHES: Record<string, string> = { Beige: "#D9C7A7", Navy: "#1F2A44" };
const colourSwatches = (names: string[]): Picture[] => names.map((name) => ({ colour: colourSwatch(name) ?? EXTRA_SWATCHES[name] ?? "#FFFFFF" }));

export const PALETTES: { name: string; colours: string[] }[] = [
  { name: "Warm neutrals", colours: ["#EFE6D6", "#D8C3A0", "#B08A5E", "#7A5A3E", "#3E2C20"] },
  { name: "Stone and slate", colours: ["#F1F0EC", "#C9CBCC", "#8E9599", "#4F5A62", "#22272B"] },
  { name: "Monochrome", colours: ["#FFFFFF", "#D6D1C8", "#8C877F", "#3F3C38", "#151413"] },
  { name: "Navy and camel", colours: ["#F3EBDD", "#C19A6B", "#8FA3BF", "#2B3A5C", "#151F33"] },
  { name: "Cobalt and cream", colours: ["#2340D9", "#F2EBDD", "#151413", "#BFD3EA", "#D9CBB0"] },
  { name: "Denim blues", colours: ["#F7F7F5", "#C8D8EA", "#7F9CC0", "#3D5A80", "#1F2A44"] },
  { name: "Sage and stone", colours: ["#EEF0E6", "#C7CFB7", "#9AA88A", "#5F6E55", "#2F3A2C"] },
  { name: "Earth", colours: ["#7A4A2A", "#A9764A", "#6B6B3A", "#D9C3A0", "#3B3326"] },
  { name: "Berry and blush", colours: ["#F4DCD6", "#E3A3A8", "#B3262E", "#6E1F2E", "#3A1A22"] },
  { name: "Soft pastels", colours: ["#F6D6DC", "#F8E7B9", "#CFE5D6", "#CBD8F0", "#E2D4F0"] },
  { name: "Jewel tones", colours: ["#0F5C4D", "#1D2F6F", "#6A1B4D", "#B8860B", "#7A1F2B"] },
  { name: "Sunset", colours: ["#F7C59F", "#EF8A62", "#D9534F", "#8E3B5A", "#3E2A47"] },
  { name: "Citrus pop", colours: ["#F5F2EC", "#F4E04D", "#F2A93B", "#E8553B", "#2E7D5B"] },
  { name: "Red and black", colours: ["#F5F2EC", "#D6D1C8", "#C8102E", "#5C0A14", "#151413"] },
];

export const SWATCHES = [
  "#151413", "#FFFFFF", "#E7DCC8", "#B49A7A", "#7A4A2A", "#8C877F", "#1F2A44", "#2340D9", "#BFD3EA",
  "#6B6B3A", "#D7E04A", "#F2A93B", "#E8553B", "#B3262E", "#6E1F2E", "#E9C3BF", "#7B5EA7", "#2E7D5B",
];

const PATTERNS = ["Stripes", "Spots", "Check", "Leopard", "Zebra", "Sequins", "Fluffy", "Crochet", "Cable knit", "Satin sheen", "Lace", "Clashing stripes", "Texture on texture", "Brocade and denim"];

export const looksQuestion = (index: number): Question => ({ id: `look_${index + 1}`, options: ["Like", "Not me"], single: true });
export const lookReasonsQuestion = (index: number): Question => ({ id: `look_${index + 1}_why`, heading: "Why?", options: LOOK_REASONS });
export const PALETTE_QUESTION: Question = { id: "palettes", options: PALETTES.map((palette) => palette.name) };
export const OWN_WORDS = "seen_own";
export const OWN_PALETTE = "palette_own";
/** W2: the colours I own most, kept when I pick the "From your wardrobe" palette. */
export const WARDROBE_PALETTE = "palette_wardrobe";

/** The prototype's Fitting, chapter by chapter. Filming the wardrobe arrives with W2. */
export const STEPS: Step[] = [
  {
    chapter: "About you",
    title: "What's your biggest style challenge?",
    questions: [
      {
        id: "challenge",
        rows: true,
        options: [
          "I don't know what suits me",
          "I struggle to put outfits together",
          "My wardrobe doesn't reflect who I am",
          "I buy things but never wear them",
          "I don't have the right clothes for my lifestyle",
          "I want to experiment but don't know where to start",
          ...OPT_OUT,
        ],
      },
    ],
  },
  {
    chapter: "About you",
    title: "How do you want people to see you?",
    note: "Only you can see this.",
    kind: "keywords",
    questions: [
      {
        id: "seen",
        options: ["Confident", "Creative", "Polished", "Approachable", "Effortless", "Bold", "Playful", "Elegant", "Relaxed", "Sharp", "Romantic", "Understated", "Joyful", "Considered", "Unexpected", "Warm", ...OPT_OUT],
      },
    ],
  },
  {
    chapter: "About you",
    title: "Which matters more to you?",
    kind: "scale",
    questions: [{ id: "comfort", options: ["Comfort", "Mostly comfort", "Both equally", "Mostly aesthetic", "Aesthetic"], single: true }],
  },
  { chapter: "Taste", title: "Which of these feel like you?", kind: "looks", questions: LOOKS.map((_, index) => looksQuestion(index)) },
  {
    chapter: "Taste",
    title: "Which patterns and textures do you like?",
    questions: [{ id: "patterns", options: [...PATTERNS, ...OPT_OUT], images: PATTERN_PHOTOS }],
  },
  {
    chapter: "Colour",
    title: "How do you feel about colour?",
    questions: [
      {
        id: "colour",
        options: ["Mostly neutrals", "A little colour", "Colour in small accents", "Lots of colour", "I love experimenting", ...OPT_OUT],
        single: true,
        rows: true,
        swatches: [
          ["#E7DCC8", "#CFC4B2", "#8C877F", "#151413"],
          ["#E7DCC8", "#CFC4B2", "#8C877F", "#B3262E"],
          ["#151413", "#E7DCC8", "#BFC26B", "#0E39CF"],
          ["#0E39CF", "#BFC26B", "#E8553B", "#B3262E"],
          ["#BFC26B", "#E9C3BF", "#0E39CF", "#7A4A2A"],
        ],
      },
    ],
  },
  {
    chapter: "Colour",
    title: "Film your wardrobe",
    note: "Hold up each piece and say what it is. We\u2019ll pull your colours and pieces from it. It\u2019s optional but recommended, and you can do it later.",
    kind: "film",
    questions: [],
  },
  { chapter: "Colour", title: "Pick the palettes you love", kind: "palettes", questions: [PALETTE_QUESTION] },
  {
    chapter: "Shape",
    title: "What shapes do you reach for?",
    kind: "groups",
    questions: [
      { id: "shape_tops", heading: "Tops", options: ["Fitted", "Relaxed", "Oversized", "Cropped", "Longline", "Not sure"] },
      { id: "shape_bottoms", heading: "Bottoms", options: ["Wide leg", "Straight", "Tapered", "Skinny", "Relaxed", "Not sure"] },
      { id: "shape_dresses", heading: "Dresses", options: ["Mini", "Midi", "Maxi", "Fitted", "Flowing", "Not sure"] },
      { id: "shape_skirts", heading: "Skirts", options: ["Mini", "Midi", "Maxi", "A line", "Pencil", "Not sure"] },
      { id: "shape_trousers", heading: "Trousers", options: ["High rise", "Mid rise", "Low rise", "Not sure"] },
      { id: "shape_outerwear", heading: "Outerwear", options: ["Tailored", "Oversized", "Cropped", "Longline", "Not sure"] },
      { id: "shape_shoes", heading: "Shoes", options: ["Flats", "Trainers", "Heels", "Boots", "Sandals", "Not sure"] },
      { id: "shape_accessories", heading: "Accessories", options: ["Minimal", "Statement", "Layered", "Practical", "Not sure"] },
    ],
  },
  {
    chapter: "Fabric",
    title: "Which fabrics do you prefer?",
    questions: [
      {
        id: "fabrics",
        options: ["Linen", "Cotton", "Denim", "Wool", "Cashmere", "Silk", "Satin", "Leather", "Suede", "Knitwear", "Technical", "Synthetics", ...OPT_OUT],
        images: [
          photo.linen, photo.cotton, photo.denim, photo.wool, photo.cashmere, photo.silk,
          photo.satin, photo.leather, photo.suede, photo.knitwear, photo.technical, photo.synthetics,
        ],
        notes: [
          "Breezy · crisp", "Easy · everyday", "Sturdy · worn in", "Warm · textured", "Soft · light", "Fluid · cool",
          "Sheen · smooth", "Structured · lasting", "Soft · matte", "Cosy · chunky", "Stretch · quick drying", "Shine · easy care",
        ],
      },
      {
        id: "fabric_qualities",
        heading: "What matters in a fabric",
        options: ["Natural fabrics", "Soft and tactile", "Structured", "Lightweight and breathable", "Stretch and flexibility", "Easy care"],
      },
    ],
  },
  {
    chapter: "Life",
    title: "What do you need to dress for?",
    questions: [
      pictured({
        id: "occasions",
        options: [
          "Working in an office", "Working from home", "Business meetings", "Client facing work", "School drop off and pick up",
          "Time with children", "Everyday errands", "Walking", "Cycling", "Running and gym", "Socialising", "Date nights", "Dinner out",
          "Travel", "Holidays", "Weddings", "Formal events", "Parties", "Outdoor activities", "Special hobbies", ...OPT_OUT,
        ],
      }),
    ],
  },
  {
    chapter: "Nevers",
    title: "Anything you never wear?",
    questions: [
      { id: "never_colours", heading: "Colours you never wear", options: [...NEVER_COLOURS, ...OPT_OUT], images: colourSwatches(NEVER_COLOURS) },
      {
        id: "never_fabrics",
        heading: "Fabrics you dislike",
        options: ["Linen", "Wool", "Silk", "Satin", "Leather", "Suede", "Synthetics", "Polyester", "Mohair", "Velvet", ...OPT_OUT],
        images: [photo.linen, photo.wool, photo.silk, photo.satin, photo.leather, photo.suede, photo.synthetics, null, photo.mohair, photo.velvet],
      },
      pictured({ id: "never_necklines", heading: "Necklines you avoid", options: ["Crew", "V neck", "Scoop", "Square", "High neck", "Off shoulder", "Halter", "Strapless", ...OPT_OUT] }),
    ],
  },
  {
    chapter: "Nevers",
    title: "A few more",
    questions: [
      pictured({ id: "never_show", heading: "Areas you prefer to cover", options: ["Arms", "Shoulders", "Midriff", "Legs", "Back", "Chest", ...OPT_OUT] }),
      pictured({ id: "never_lengths", heading: "Lengths you feel uncomfortable in", options: ["Mini", "Cropped tops", "Ankle length", "Floor length", "Short sleeves", "Sleeveless", ...OPT_OUT] }),
      pictured({ id: "heels", heading: "Do you wear heels?", options: ["Yes", "Sometimes", "Never"], single: true }),
      pictured({ id: "footwear", heading: "Footwear", options: ["Practical", "Statement", "A bit of both"], single: true }),
      pictured({ id: "never_wear", heading: "Anything you don't wear at all", options: ["Dresses", "Skirts", "Shorts", "Jumpsuits", "Crop tops", "Bodycon", "Heels", "Trainers", ...OPT_OUT] }),
    ],
  },
];

/** Picks or unpicks an option. "None of these" and "Not sure yet" stand alone; single questions keep one pick. */
export function toggle(answers: FittingAnswers, question: Question, option: string): FittingAnswers {
  const current = answers[question.id] ?? [];
  const picked = current.includes(option);
  let next: string[];
  if (picked) {
    next = current.filter((item) => item !== option);
  } else if (question.single || OPT_OUT.includes(option)) {
    next = [option];
  } else {
    next = [...current.filter((item) => !OPT_OUT.includes(item)), option];
  }
  return { ...answers, [question.id]: next };
}

/** Adds one of my own words, once, up to 10. */
export function addOwnWord(answers: FittingAnswers, word: string): FittingAnswers {
  const clean = word.trim().slice(0, 60);
  const words = answers[OWN_WORDS] ?? [];
  if (!clean || words.length >= MAX_OWN_WORDS || words.some((item) => item.toLowerCase() === clean.toLowerCase())) {
    return answers;
  }
  return { ...answers, [OWN_WORDS]: [...words, clean] };
}

export type FittingSummary = { palettes: string[][]; seen: string[]; fabrics: string[]; occasions: string[]; nevers: string[] };

/** What the last page shows: the answers that say something, leaving out "None of these" and "Not sure yet". */
export function summarise(answers: FittingAnswers): FittingSummary {
  const picks = (id: string) => (answers[id] ?? []).filter((item) => !OPT_OUT.includes(item));
  const own = answers[OWN_PALETTE] ?? [];
  const fromWardrobe = answers[WARDROBE_PALETTE] ?? [];
  return {
    palettes: [
      ...(fromWardrobe.length > 0 ? [fromWardrobe] : []),
      ...picks("palettes").flatMap((name) => PALETTES.filter((palette) => palette.name === name).map((palette) => palette.colours)),
      ...(own.length > 0 ? [own] : []),
    ],
    seen: [...picks("seen"), ...picks(OWN_WORDS)],
    fabrics: [...picks("fabrics"), ...picks("fabric_qualities")],
    occasions: picks("occasions"),
    nevers: [...picks("never_colours").map((colour) => `Never wear ${colour.toLowerCase()}`), ...picks("never_fabrics").map((fabric) => `No ${fabric.toLowerCase()}`)],
  };
}

/** D5: a new occasion's filters start from my Fitting colours and fabrics, leaving out my nevers. */
export function filtersFromFitting(answers: FittingAnswers): ShopFilters {
  const neverColours = answers.never_colours ?? [];
  const neverFabrics = answers.never_fabrics ?? [];
  const colours = summarise(answers)
    .palettes.flat()
    .map(nearestColourName)
    .filter((name): name is string => name !== null && !neverColours.includes(name));
  const fabrics = (answers.fabrics ?? [])
    .map((fabric) => (fabric === "Knitwear" ? "Knit" : fabric))
    .filter((fabric) => FABRICS.includes(fabric) && !neverFabrics.includes(fabric));
  return { ...NO_FILTERS, colours: [...new Set(colours)], fabrics: [...new Set(fabrics)] };
}

/** D5: the moments I said I dress for, offered as names for a new occasion. */
export function suggestedOccasions(answers: FittingAnswers, existing: string[]): string[] {
  const taken = existing.map((name) => name.toLowerCase());
  return summarise(answers).occasions.filter((name) => !taken.includes(name.toLowerCase()));
}

const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

export async function getMyFitting(): Promise<Result<MyFitting | null>> {
  const { data, error } = await supabase.from("fittings").select("answers, finished_at, skipped_at").maybeSingle();
  if (error) {
    console.error("Loading Your Fitting failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  if (!data) {
    return { ok: true, value: null };
  }
  return { ok: true, value: { answers: readAnswers(data.answers), finishedAt: data.finished_at, skippedAt: data.skipped_at } };
}

export async function saveFitting(answers: FittingAnswers, finished: boolean): Promise<Result<null>> {
  const { error } = await supabase.rpc("save_fitting", { p_answers: answers, p_finished: finished });
  if (error) {
    console.error("Saving Your Fitting failed", error);
    return { ok: false, message: error.code === "22023" ? error.message : "We couldn't save your answers. Try again." };
  }
  return { ok: true, value: null };
}

export async function skipFitting(): Promise<Result<null>> {
  const { error } = await supabase.rpc("skip_fitting");
  if (error) {
    console.error("Skipping Your Fitting failed", error);
    return { ok: false, message: "That didn't work. Try again." };
  }
  return { ok: true, value: null };
}

function readAnswers(value: unknown): FittingAnswers {
  const answers: FittingAnswers = {};
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    for (const [key, picks] of Object.entries(value)) {
      if (Array.isArray(picks)) {
        answers[key] = picks.filter((pick): pick is string => typeof pick === "string");
      }
    }
  }
  return answers;
}
