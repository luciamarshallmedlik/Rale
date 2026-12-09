import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { useCallback, useRef, useState } from "react";

import { joinSpeech, type SpokenCommand, spokenCommand, withoutCommand } from "@/lib/dictation";

/**
 * Turns what the seller says into text on the phone, using the phone's own speech recognition.
 * Nothing is recorded or uploaded. Calls onCommand when the seller says "Photo", "Next" or "Finished".
 */
export function useDictation(onCommand: (command: SpokenCommand) => void) {
  // Whether the seller wants us listening, and whether the phone's recognizer is currently running.
  const listening = useRef(false);
  const running = useRef(false);
  // After a restart, late results from before it are ignored until the recognizer starts again.
  const ignoring = useRef(false);
  // kept: words from before the last command. final and interim: what the recognizer has heard since.
  const heard = useRef({ kept: "", final: "", interim: "" });
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const everything = () => joinSpeech(joinSpeech(heard.current.kept, heard.current.final), heard.current.interim);

  const startRecognizer = useCallback(() => {
    running.current = true;
    ExpoSpeechRecognitionModule.start({
      lang: "en-GB",
      interimResults: true,
      continuous: true,
      addsPunctuation: true,
      requiresOnDeviceRecognition: ExpoSpeechRecognitionModule.supportsOnDeviceRecognition(),
    });
  }, []);

  /** Stops the recognizer so it starts fresh; the "end" event starts it again while we're listening. */
  const restart = useCallback(() => {
    if (running.current) {
      ignoring.current = true;
      ExpoSpeechRecognitionModule.abort();
    } else {
      startRecognizer();
    }
  }, [startRecognizer]);

  useSpeechRecognitionEvent("start", () => {
    ignoring.current = false;
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (!listening.current || ignoring.current) {
      return;
    }
    const said = event.results[0]?.transcript ?? "";
    const command = spokenCommand(said);
    if (command) {
      heard.current = { kept: joinSpeech(joinSpeech(heard.current.kept, heard.current.final), withoutCommand(said)), final: "", interim: "" };
      setText(heard.current.kept);
      restart();
      onCommand(command);
      return;
    }
    heard.current = event.isFinal
      ? { ...heard.current, final: joinSpeech(heard.current.final, said), interim: "" }
      : { ...heard.current, interim: said };
    setText(everything());
  });

  useSpeechRecognitionEvent("end", () => {
    running.current = false;
    if (listening.current) {
      startRecognizer();
    }
  });

  useSpeechRecognitionEvent("error", (event) => {
    if (event.error === "no-speech" || event.error === "aborted") {
      return;
    }
    console.error("Speech recognition failed", event.error, event.message);
    listening.current = false;
    setError("We couldn't hear you. Tap the buttons instead, and add any details when you check the draft.");
  });

  /** Starts listening for a new piece, forgetting what was said about the last one. */
  const start = useCallback(() => {
    heard.current = { kept: "", final: "", interim: "" };
    setText("");
    setError(null);
    listening.current = true;
    restart();
  }, [restart]);

  const stop = useCallback(() => {
    listening.current = false;
    ExpoSpeechRecognitionModule.abort();
  }, []);

  /** Everything said about the current piece, without the commands. */
  const transcript = () => everything();

  return { text, error, listening: error === null, start, stop, transcript };
}
