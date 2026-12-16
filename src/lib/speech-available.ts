import { requireOptionalNativeModule } from "expo";

/** Whether this build has the phone's speech recognition. Expo Go doesn't, so filming is only in the RALE app. */
export const SPEECH_AVAILABLE = requireOptionalNativeModule("ExpoSpeechRecognition") !== null;
