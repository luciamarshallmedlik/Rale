import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FilmWardrobe } from "@/components/film-wardrobe";
import { PublishRulesPrompt } from "@/components/publish-rules-prompt";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  addOwnWord,
  CHAPTERS,
  type FittingAnswers,
  getMyFitting,
  lookReasonsQuestion,
  LOOKS,
  looksQuestion,
  MAX_OWN_COLOURS,
  OWN_PALETTE,
  OWN_WORDS,
  PALETTE_QUESTION,
  PALETTES,
  type Picture,
  type Question,
  saveFitting,
  skipFitting,
  type Step,
  STEPS,
  summarise,
  SWATCHES,
  toggle,
  WARDROBE_PALETTE,
} from "@/lib/fitting";
import { getRulesPublic, suggestRules } from "@/lib/rules";
import { useSession } from "@/lib/session";
import { getWardrobePieces, wardrobePalette } from "@/lib/wardrobe";

type Suggesting = { status: "idle" | "working" | "done" } | { status: "failed"; message: string };

const INTRO = 0;
const SUMMARY = STEPS.length + 1;

/** W1: the Fitting, the prototype's short style quiz. Answers save as I go, and I can change them any time. */
export default function Fitting() {
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(INTRO);
  const [answers, setAnswers] = useState<FittingAnswers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState<Suggesting>({ status: "idle" });

  useEffect(() => {
    let current = true;
    getMyFitting().then((result) => {
      if (!current) {
        return;
      }
      if (result.ok && result.value) {
        setAnswers(result.value.answers);
      } else if (!result.ok) {
        setError(result.message);
      }
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, []);

  async function moveTo(next: number) {
    if (step > INTRO && step < SUMMARY) {
      setBusy(true);
      const saved = await saveFitting(answers, next === SUMMARY);
      setBusy(false);
      if (!saved.ok) {
        return setError(saved.message);
      }
    }
    setError(null);
    setStep(next);
    if (next === SUMMARY) {
      suggest();
    }
  }

  // W4: finishing the Fitting asks the AI for suggested rules, ready under Wardrobe → Rules.
  async function suggest() {
    setSuggesting({ status: "working" });
    const result = await suggestRules();
    setSuggesting(result.ok ? { status: "done" } : { status: "failed", message: result.message });
  }

  async function skip() {
    setBusy(true);
    const skipped = await skipFitting();
    setBusy(false);
    if (!skipped.ok) {
      return setError(skipped.message);
    }
    leave();
  }

  if (loading) {
    return (
      <View style={styles.screen}>
        <ActivityIndicator color={colors.ink} style={styles.loading} />
      </View>
    );
  }

  const current = STEPS[step - 1];
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>RALE</Text>
        {current ? <Progress chapter={current.chapter} step={step} /> : null}
        {step === INTRO ? <Intro /> : null}
        {current ? <StepView step={current} answers={answers} onChange={setAnswers} /> : null}
        {step === SUMMARY ? <Summary answers={answers} /> : null}
        {step === SUMMARY ? <SuggestedRules suggesting={suggesting} onRetry={suggest} /> : null}
        {step === SUMMARY && suggesting.status === "done" ? <AskToPublish /> : null}
        <FormError message={error} />
      </ScrollView>
      <View style={styles.footer}>
        {step === INTRO ? (
          <>
            <Button label="Start" onPress={() => moveTo(1)} />
            <Button label="Skip for now" variant="secondary" onPress={skip} busy={busy} />
          </>
        ) : step === SUMMARY ? (
          <>
            <Button label="See my wardrobe" onPress={() => router.replace("/wardrobe")} />
            <Button label="Change answers" variant="secondary" onPress={() => setStep(1)} />
          </>
        ) : (
          <View style={styles.row}>
            <View style={styles.half}>
              <Button label="Back" variant="secondary" onPress={() => moveTo(step - 1)} disabled={busy} />
            </View>
            <View style={styles.half}>
              <Button label={step === STEPS.length ? "Finish" : "Continue"} onPress={() => moveTo(step + 1)} busy={busy} />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

function leave() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/");
  }
}

function Intro() {
  return (
    <View style={styles.intro}>
      <Text accessibilityRole="header" style={styles.introTitle}>
        The Fitting
      </Text>
      <Text style={styles.introText}>Seven short chapters. Your answers set up your first wardrobe rules, and you can change them any time.</Text>
    </View>
  );
}

function Progress({ chapter, step }: { chapter: Step["chapter"]; step: number }) {
  const chapterIndex = CHAPTERS.indexOf(chapter);
  return (
    <View style={styles.progress}>
      <Text style={styles.chapter}>{chapter}</Text>
      <View style={styles.bars} accessibilityLabel={`Chapter ${chapterIndex + 1} of ${CHAPTERS.length}`}>
        {CHAPTERS.map((name, index) => {
          const steps = STEPS.map((item, at) => (item.chapter === name ? at + 1 : null)).filter((at) => at !== null);
          const done = steps.filter((at) => at <= step).length / steps.length;
          return (
            <View key={name} style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.round((index < chapterIndex ? 1 : done) * 100)}%` }]} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

function StepView({ step, answers, onChange }: { step: Step; answers: FittingAnswers; onChange: (answers: FittingAnswers) => void }) {
  return (
    <View style={styles.step}>
      <Text accessibilityRole="header" style={styles.title}>
        {step.title}
      </Text>
      {step.note ? <Text style={styles.muted}>{step.note}</Text> : null}
      {step.kind === "looks" ? (
        <Looks answers={answers} onChange={onChange} />
      ) : step.kind === "palettes" ? (
        <Palettes answers={answers} onChange={onChange} />
      ) : step.kind === "film" ? (
        <FilmWardrobe />
      ) : (
        step.questions.map((question) => <QuestionView key={question.id} question={question} answers={answers} onChange={onChange} />)
      )}
      {step.kind === "keywords" ? <OwnWords answers={answers} onChange={onChange} /> : null}
    </View>
  );
}

function QuestionView({ question, answers, onChange }: { question: Question; answers: FittingAnswers; onChange: (answers: FittingAnswers) => void }) {
  const picked = answers[question.id] ?? [];
  const images = question.images;
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  return (
    <View style={styles.question}>
      {question.heading ? <Text style={styles.heading}>{question.heading}</Text> : null}
      <View style={images ? styles.tiles : styles.chips}>
        {question.options.map((option, index) => {
          const selected = picked.includes(option);
          return images && index < images.length ? (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={option}
              accessibilityState={{ selected }}
              onPress={() => onChange(toggle(answers, question, option))}
              style={[styles.tile, isWide && styles.tileWide]}
            >
              <PictureTile picture={images[index] ?? null} selected={selected} />
              <Text style={styles.tileLabel}>{option}</Text>
              {question.notes?.[index] ? <Text style={styles.tileNote}>{question.notes[index]}</Text> : null}
            </Pressable>
          ) : (
            <Chip key={option} label={option} selected={selected} onPress={() => onChange(toggle(answers, question, option))} />
          );
        })}
      </View>
    </View>
  );
}

/** An option's photo, its colour, or a plain tile until its photo arrives. */
function PictureTile({ picture, selected }: { picture: Picture; selected: boolean }) {
  if (picture === null) {
    return <View style={[styles.tilePhoto, styles.tileToCome, selected && styles.tileSelected]} />;
  }
  if (typeof picture === "object" && "colour" in picture) {
    return <View style={[styles.tilePhoto, styles.tileSwatch, { backgroundColor: picture.colour }, selected && styles.tileSelected]} />;
  }
  return <Image testID="fitting-photo" source={picture} style={[styles.tilePhoto, selected && styles.tileSelected]} contentFit="cover" />;
}

function OwnWords({ answers, onChange }: { answers: FittingAnswers; onChange: (answers: FittingAnswers) => void }) {
  const [word, setWord] = useState("");
  const words = answers[OWN_WORDS] ?? [];
  function add() {
    onChange(addOwnWord(answers, word));
    setWord("");
  }
  return (
    <View style={styles.question}>
      <View style={styles.chips}>
        {words.map((item) => (
          <Chip key={item} label={`${item} ×`} selected onPress={() => onChange({ ...answers, [OWN_WORDS]: words.filter((other) => other !== item) })} />
        ))}
      </View>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Add your own"
          placeholder="Add your own"
          placeholderTextColor={colors.muted}
          value={word}
          onChangeText={setWord}
          onSubmitEditing={add}
          maxLength={60}
          style={styles.input}
        />
        <Chip label="Add" selected={false} onPress={add} />
      </View>
    </View>
  );
}

function Looks({ answers, onChange }: { answers: FittingAnswers; onChange: (answers: FittingAnswers) => void }) {
  return (
    <View style={styles.looks}>
      {LOOKS.map((photo, index) => {
        const question = looksQuestion(index);
        const verdict = answers[question.id]?.[0];
        return (
          <View key={question.id} style={styles.look}>
            <Image source={photo} accessibilityLabel={`Look ${index + 1}`} style={styles.lookPhoto} contentFit="cover" />
            <View style={styles.verdicts}>
              {question.options.map((option) => (
                <Chip
                  key={option}
                  label={option}
                  selected={verdict === option}
                  onPress={() => onChange(toggle(answers, question, option))}
                />
              ))}
            </View>
            {verdict ? <QuestionView question={lookReasonsQuestion(index)} answers={answers} onChange={onChange} /> : null}
          </View>
        );
      })}
    </View>
  );
}

function Palettes({ answers, onChange }: { answers: FittingAnswers; onChange: (answers: FittingAnswers) => void }) {
  const [making, setMaking] = useState(false);
  const [fromWardrobe, setFromWardrobe] = useState<string[]>([]);
  const question = PALETTE_QUESTION;
  const own = answers[OWN_PALETTE] ?? [];
  const wardrobePicked = (answers[WARDROBE_PALETTE] ?? []).length > 0;
  const userId = useSession().session?.user.id;

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    getWardrobePieces(userId).then((result) => {
      if (current && result.ok) {
        setFromWardrobe(wardrobePalette(result.value));
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  return (
    <View style={styles.question}>
      {fromWardrobe.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="From your wardrobe"
          accessibilityState={{ selected: wardrobePicked }}
          onPress={() => onChange({ ...answers, [WARDROBE_PALETTE]: wardrobePicked ? [] : fromWardrobe })}
          style={[styles.palette, wardrobePicked && styles.paletteSelected]}
        >
          <Swatches colours={fromWardrobe} />
          <Text style={styles.paletteName}>From your wardrobe</Text>
        </Pressable>
      ) : null}
      {PALETTES.map((palette) => {
        const selected = (answers.palettes ?? []).includes(palette.name);
        return (
          <Pressable
            key={palette.name}
            accessibilityRole="button"
            accessibilityLabel={palette.name}
            accessibilityState={{ selected }}
            onPress={() => onChange(toggle(answers, question, palette.name))}
            style={[styles.palette, selected && styles.paletteSelected]}
          >
            <Swatches colours={palette.colours} />
            <Text style={styles.paletteName}>{palette.name}</Text>
          </Pressable>
        );
      })}
      <View style={[styles.palette, own.length > 0 && styles.paletteSelected]}>
        <Swatches colours={own} empty={MAX_OWN_COLOURS - own.length} onRemove={(at) => onChange({ ...answers, [OWN_PALETTE]: own.filter((_, index) => index !== at) })} />
        <Text style={styles.paletteName}>Yours</Text>
      </View>
      <Chip label={making ? "Done" : "Make your own"} selected={making} onPress={() => setMaking(!making)} />
      {making ? (
        <View style={styles.chips}>
          {SWATCHES.map((colour) => (
            <Pressable
              key={colour}
              accessibilityRole="button"
              accessibilityLabel={`Add colour ${colour}`}
              onPress={() => own.length < MAX_OWN_COLOURS && onChange({ ...answers, [OWN_PALETTE]: [...own, colour] })}
              style={[styles.swatchButton, { backgroundColor: colour }]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Swatches({ colours, empty = 0, onRemove }: { colours: string[]; empty?: number; onRemove?: (index: number) => void }) {
  return (
    <View style={styles.swatches}>
      {colours.map((colour, index) =>
        onRemove ? (
          <Pressable
            key={`${colour}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={`Remove colour ${colour}`}
            onPress={() => onRemove(index)}
            style={[styles.swatch, { backgroundColor: colour }]}
          />
        ) : (
          <View key={`${colour}-${index}`} style={[styles.swatch, { backgroundColor: colour }]} />
        ),
      )}
      {Array.from({ length: empty }, (_, index) => (
        <View key={`empty-${index}`} style={[styles.swatch, styles.swatchEmpty]} />
      ))}
    </View>
  );
}

/** W6: at the end of the Fitting, I'm asked whether to publish my rules, unless they're already published. */
function AskToPublish() {
  const userId = useSession().session?.user.id;
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    getRulesPublic(userId).then((result) => current && result.ok && setAsking(!result.value));
    return () => {
      current = false;
    };
  }, [userId]);

  return asking && userId ? <PublishRulesPrompt userId={userId} onAnswered={() => setAsking(false)} /> : null;
}

function SuggestedRules({ suggesting, onRetry }: { suggesting: Suggesting; onRetry: () => void }) {
  if (suggesting.status === "idle") {
    return null;
  }
  return (
    <View style={styles.question}>
      <Text style={styles.heading}>Your rules</Text>
      {suggesting.status === "working" ? (
        <View style={styles.row}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.text}>Suggesting rules from your answers</Text>
        </View>
      ) : null}
      {suggesting.status === "done" ? (
        <>
          <Text style={styles.text}>Your suggested rules are ready. Accept the ones that feel like you.</Text>
          <Button label="See my rules" onPress={() => router.replace("/wardrobe?tab=Rules")} />
        </>
      ) : null}
      {suggesting.status === "failed" ? (
        <>
          <FormError message={suggesting.message} />
          <Button label="Try again" variant="secondary" onPress={onRetry} />
        </>
      ) : null}
    </View>
  );
}

function Summary({ answers }: { answers: FittingAnswers }) {
  const summary = summarise(answers);
  const groups: [string, string[]][] = [
    ["How you want to be seen", summary.seen],
    ["Fabrics", summary.fabrics],
    ["Occasions", summary.occasions],
    ["Nevers", summary.nevers],
  ];
  return (
    <View style={styles.step}>
      <Text accessibilityRole="header" style={styles.introTitle}>
        You&apos;re all fitted
      </Text>
      <Text style={styles.text}>Saved to My Wardrobe. Your first rules come from this, and you can edit it any time.</Text>
      {summary.palettes.length > 0 ? (
        <View style={styles.question}>
          <Text style={styles.heading}>Your palettes</Text>
          {summary.palettes.map((colours, index) => (
            <Swatches key={index} colours={colours} />
          ))}
        </View>
      ) : null}
      {groups.map(([heading, items]) =>
        items.length > 0 ? (
          <View key={heading} style={styles.question}>
            <Text style={styles.heading}>{heading}</Text>
            <View style={styles.chips}>
              {items.map((item) => (
                <View key={item} style={styles.tag}>
                  <Text style={styles.tagLabel}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    marginTop: 80,
  },
  content: {
    gap: 18,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 32,
  },
  brand: {
    fontFamily: fonts.body,
    fontSize: 14,
    letterSpacing: 2,
    color: colors.ink,
  },
  progress: {
    gap: 8,
  },
  chapter: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  bars: {
    flexDirection: "row",
    gap: 4,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.line,
  },
  barFill: {
    height: 4,
    backgroundColor: colors.ink,
  },
  intro: {
    alignItems: "center",
    gap: 14,
    marginTop: 80,
  },
  introTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 80,
    lineHeight: 80,
    textAlign: "center",
    color: colors.ink,
  },
  introText: {
    maxWidth: 420,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    color: colors.muted,
  },
  step: {
    gap: 16,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  question: {
    gap: 10,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  tile: {
    width: "31%",
    gap: 4,
  },
  tileWide: {
    width: "15%",
  },
  tilePhoto: {
    aspectRatio: 1,
    borderRadius: radius.photo,
    borderWidth: 3,
    borderColor: "transparent",
  },
  tileSelected: {
    borderWidth: 3,
    borderColor: colors.ink,
  },
  tileToCome: {
    backgroundColor: colors.placeholder,
  },
  tileSwatch: {
    borderWidth: 1,
    borderColor: colors.line,
  },
  tileNote: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.muted,
  },
  tileLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  looks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  look: {
    width: "47%",
    gap: 8,
  },
  lookPhoto: {
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
  },
  verdicts: {
    flexDirection: "row",
    gap: 6,
  },
  palette: {
    gap: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  paletteSelected: {
    borderColor: colors.ink,
    borderWidth: 2,
  },
  paletteName: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  swatches: {
    flexDirection: "row",
    gap: 4,
  },
  swatch: {
    flex: 1,
    height: 28,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: colors.line,
  },
  swatchEmpty: {
    borderStyle: "dashed",
    backgroundColor: "transparent",
  },
  swatchButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  tagLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  footer: {
    gap: 8,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  half: {
    flex: 1,
  },
});
