import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FilmWardrobe } from "@/components/film-wardrobe";
import { PublishRulesPrompt } from "@/components/publish-rules-prompt";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { PictureTile } from "@/components/picture-tile";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  addOwnWord,
  CHAPTERS,
  type FittingAnswers,
  getMyFitting,
  lookReasonsQuestion,
  LOOKS,
  NONE,
  NOT_SURE,
  looksQuestion,
  MAX_OWN_COLOURS,
  OWN_PALETTE,
  OWN_WORDS,
  PALETTE_QUESTION,
  PALETTES,
  type Question,
  saveFitting,
  type Step,
  STEPS,
  summarise,
  SWATCHES,
  toggle,
  WARDROBE_PALETTE,
} from "@/lib/fitting";
import { getRulesPublic, NOTHING_TO_SUGGEST, suggestRules } from "@/lib/rules";
import { useSession } from "@/lib/session";
import { getWardrobePieces, wardrobePalette } from "@/lib/wardrobe";

type Suggesting = { status: "idle" | "working" | "done" } | { status: "failed"; message: string };

const INTRO = 0;
const SUMMARY = STEPS.length + 1;

/** W1: Your Fitting, the prototype's short style quiz. Answers save as I go, and I can change them any time. */
export default function Fitting() {
  const insets = useSafeAreaInsets();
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

  // W4: finishing Your Fitting asks the AI for suggested rules, ready under Wardrobe → Rules.
  async function suggest() {
    setSuggesting({ status: "working" });
    const result = await suggestRules();
    if (!result.ok || result.value === 0) {
      return setSuggesting({ status: "failed", message: result.ok ? NOTHING_TO_SUGGEST : result.message });
    }
    setSuggesting({ status: "done" });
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
      {/* Keeps the buttons clear of the iPhone's home bar. */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        {step === INTRO ? (
          <>
            <Button label="Start" onPress={() => moveTo(1)} />
            <Button label="Back" variant="secondary" onPress={leave} />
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
        Your Fitting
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
      {step.note && step.kind === "keywords" ? (
        <View style={styles.private}>
          <Icon name="lock" size={14} color={colors.muted} />
          <Text style={styles.muted}>{step.note}</Text>
        </View>
      ) : step.note ? (
        <Text style={styles.muted}>{step.note}</Text>
      ) : null}
      {step.kind === "looks" ? (
        <Looks answers={answers} onChange={onChange} />
      ) : step.kind === "palettes" ? (
        <Palettes answers={answers} onChange={onChange} />
      ) : step.kind === "film" ? (
        <FilmWardrobe />
      ) : step.kind === "scale" ? (
        step.questions.map((question) => <Scale key={question.id} question={question} answers={answers} onChange={onChange} />)
      ) : step.kind === "groups" ? (
        <View style={styles.groups}>
          {step.questions.map((question, index) => (
            <View key={question.id} style={[styles.group, index > 0 && styles.groupDivider]}>
              <QuestionView question={question} answers={answers} onChange={onChange} />
            </View>
          ))}
        </View>
      ) : (
        step.questions.map((question) => <QuestionView key={question.id} question={question} answers={answers} onChange={onChange} />)
      )}
      {step.kind === "keywords" ? <OwnWords answers={answers} onChange={onChange} /> : null}
    </View>
  );
}

const isOptOut = (option: string) => option === NONE || option === NOT_SURE || option === "Not sure";

type QuestionProps = { question: Question; answers: FittingAnswers; onChange: (answers: FittingAnswers) => void; small?: boolean };

/** Pictures first, then words (rows or pills), then the ways out ("None of these", "Not sure") as dashed pills. */
function QuestionView({ question, answers, onChange, small = false }: QuestionProps) {
  const picked = answers[question.id] ?? [];
  const images = question.images ?? [];
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const choose = (option: string) => onChange(toggle(answers, question, option));
  const pictured = question.options.slice(0, images.length);
  const rest = question.options.slice(images.length);
  const words = rest.filter((option) => !isOptOut(option));
  const optOuts = rest.filter(isOptOut);
  return (
    <View style={styles.question}>
      {question.heading ? <Text style={small ? styles.smallHeading : styles.heading}>{question.heading}</Text> : null}
      {pictured.length > 0 ? (
        <View style={styles.tiles}>
          {pictured.map((option, index) => {
            const selected = picked.includes(option);
            return (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityLabel={option}
                accessibilityState={{ selected }}
                onPress={() => choose(option)}
                style={[styles.tile, isWide && styles.tileWide]}
              >
                <View>
                  <PictureTile picture={images[index] ?? null} selected={selected} />
                  {selected ? (
                    <View style={styles.tick}>
                      <Icon name="check" size={14} color={colors.background} />
                    </View>
                  ) : null}
                </View>
                <Text style={styles.tileLabel}>{option}</Text>
                {question.notes?.[index] ? <Text style={styles.tileNote}>{question.notes[index]}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {question.rows ? (
        <View style={styles.rows}>
          {words.map((option, index) => (
            <AnswerRow key={option} label={option} swatches={question.swatches?.[index]} selected={picked.includes(option)} onPress={() => choose(option)} />
          ))}
        </View>
      ) : null}
      {/* Pills wrap together, with the dashed ways out last. Under rows, the ways out get a line of their own. */}
      <View style={[styles.chips, question.rows && styles.optOuts]}>
        {(question.rows ? [] : words).map((option) => (
          <WordPill key={option} label={option} small={small} selected={picked.includes(option)} onPress={() => choose(option)} />
        ))}
        {optOuts.map((option) => (
          <WordPill key={option} label={option} small={small} selected={picked.includes(option)} onPress={() => choose(option)} dashed />
        ))}
      </View>
    </View>
  );
}

type AnswerProps = { label: string; selected: boolean; onPress: () => void };

/** A long answer, as in the prototype: a full width row that fills black with a tick when picked, with its colours if it has some. */
function AnswerRow({ label, selected, onPress, swatches }: AnswerProps & { swatches?: string[] }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.answerRow, selected && styles.answerRowSelected]}
    >
      {swatches ? (
        <View style={styles.dots}>
          {swatches.map((colour, index) => (
            <View key={`${colour}-${index}`} style={[styles.dot, index > 0 && styles.dotOverlap, { backgroundColor: colour }]} />
          ))}
        </View>
      ) : null}
      <Text style={[styles.answerText, selected && styles.answerTextSelected]}>{label}</Text>
      {selected ? <Icon name="check" size={18} color={colors.background} /> : null}
    </Pressable>
  );
}

/** A word to pick, outlined in black. The ways out are dashed. */
function WordPill({ label, selected, onPress, dashed = false, small = false }: AnswerProps & { dashed?: boolean; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.wordPill, small && styles.wordPillSmall, dashed && styles.wordPillDashed, selected && styles.wordPillSelected]}
    >
      <Text style={[styles.wordText, small && styles.wordTextSmall, selected && styles.answerTextSelected]}>{label}</Text>
    </Pressable>
  );
}

/** Comfort to aesthetic: five steps along one line, with the two ends named above it. */
function Scale({ question, answers, onChange }: QuestionProps) {
  const picked = answers[question.id]?.[0];
  return (
    <View style={styles.question}>
      <View style={styles.scaleEnds} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text style={styles.scaleEnd}>{question.options[0]}</Text>
        <Text style={styles.scaleEnd}>{question.options[question.options.length - 1]}</Text>
      </View>
      <View style={styles.scale}>
        {question.options.map((option) => {
          const selected = picked === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={option}
              accessibilityState={{ selected }}
              onPress={() => onChange(toggle(answers, question, option))}
              style={[styles.scaleStep, selected && styles.answerRowSelected]}
            >
              <Text style={[styles.scaleLabel, selected && styles.answerTextSelected]}>{option}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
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
      <View style={styles.ownWord}>
        <TextInput
          accessibilityLabel="Add your own"
          placeholder="Add your own word"
          placeholderTextColor={colors.muted}
          value={word}
          onChangeText={setWord}
          onSubmitEditing={add}
          maxLength={60}
          style={styles.ownWordInput}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={add} disabled={!word.trim()} style={[styles.ownWordAdd, !word.trim() && styles.ownWordAddOff]}>
          <Icon name="plus" size={16} color={colors.background} />
          <Text style={styles.ownWordAddText}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Each look with Like and Not me over the bottom of the photo, as in the prototype, then why. */
function Looks({ answers, onChange }: { answers: FittingAnswers; onChange: (answers: FittingAnswers) => void }) {
  return (
    <View style={styles.looks}>
      {LOOKS.map((photo, index) => {
        const question = looksQuestion(index);
        const verdict = answers[question.id]?.[0];
        return (
          <View key={question.id} style={styles.look}>
            <View>
              <Image source={photo} accessibilityLabel={`Look ${index + 1}`} style={styles.lookPhoto} contentFit="cover" />
              <View style={styles.verdicts}>
                {question.options.map((option) => {
                  const selected = verdict === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityLabel={option}
                      accessibilityState={{ selected }}
                      onPress={() => onChange(toggle(answers, question, option))}
                      style={[styles.verdict, selected && styles.verdictSelected]}
                    >
                      <Icon name={option === "Like" ? "heart" : "close"} size={14} color={selected ? colors.background : colors.ink} />
                      <Text style={[styles.verdictText, selected && styles.answerTextSelected]}>{option}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {verdict ? <QuestionView question={lookReasonsQuestion(index)} answers={answers} onChange={onChange} small /> : null}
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
      <View style={styles.paletteGrid}>
        {fromWardrobe.length > 0 ? (
          <PaletteCard
            name="From your wardrobe"
            colours={fromWardrobe}
            selected={wardrobePicked}
            onPress={() => onChange({ ...answers, [WARDROBE_PALETTE]: wardrobePicked ? [] : fromWardrobe })}
          />
        ) : null}
        {PALETTES.map((palette) => (
          <PaletteCard
            key={palette.name}
            name={palette.name}
            colours={palette.colours}
            selected={(answers.palettes ?? []).includes(palette.name)}
            onPress={() => onChange(toggle(answers, question, palette.name))}
          />
        ))}
      </View>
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

/** A palette as in the prototype: a strip of its colours on a white card, two to a row. */
function PaletteCard({ name, colours, selected, onPress }: { name: string; colours: string[]; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected }} onPress={onPress} style={[styles.paletteCard, selected && styles.paletteSelected]}>
      <View style={styles.strip}>
        {colours.map((colour, index) => (
          <View key={`${colour}-${index}`} style={[styles.stripColour, { backgroundColor: colour }]} />
        ))}
      </View>
      <View style={styles.paletteFoot}>
        <Text style={styles.paletteName}>{name}</Text>
        {selected ? <Icon name="check" size={16} color={colors.ink} /> : null}
      </View>
    </Pressable>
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

/** W6: at the end of Your Fitting, I'm asked whether to publish my rules, unless they're already published. */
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
    lineHeight: 92,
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
    ...italicRoom,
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
  rows: {
    gap: 8,
  },
  smallHeading: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  tick: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  dots: {
    flexDirection: "row",
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.background,
  },
  dotOverlap: {
    marginLeft: -6,
  },
  wordPillSmall: {
    minHeight: 30,
    paddingHorizontal: 11,
  },
  wordTextSmall: {
    fontSize: 12,
  },
  scaleEnds: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  scaleEnd: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    color: colors.ink,
  },
  scale: {
    flexDirection: "row",
    gap: 6,
  },
  scaleStep: {
    flex: 1,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 12,
  },
  scaleLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 13,
    textAlign: "center",
    color: colors.ink,
  },
  groups: {
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  group: {
    paddingVertical: 14,
  },
  groupDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  verdict: {
    flex: 1,
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(244, 240, 234, 0.94)",
  },
  verdictSelected: {
    backgroundColor: colors.ink,
  },
  verdictText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  paletteGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  paletteCard: {
    width: "48.8%",
    padding: 8,
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  strip: {
    flexDirection: "row",
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.divider,
    overflow: "hidden",
  },
  stripColour: {
    flex: 1,
  },
  paletteFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    marginTop: 8,
    marginHorizontal: 4,
  },
  optOuts: {
    marginTop: 6,
  },
  answerRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 14,
  },
  answerRowSelected: {
    backgroundColor: colors.ink,
  },
  answerText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  answerTextSelected: {
    color: colors.background,
  },
  wordPill: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  wordPillDashed: {
    borderStyle: "dashed",
  },
  wordPillSelected: {
    backgroundColor: colors.ink,
  },
  wordText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  private: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -6,
  },
  ownWord: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 4,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  ownWordInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  ownWordAdd: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  ownWordAddOff: {
    opacity: 0.35,
  },
  ownWordAddText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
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
  tileNote: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.muted,
  },
  tileLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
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
    position: "absolute",
    left: 8,
    right: 8,
    bottom: 8,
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
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 14,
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
