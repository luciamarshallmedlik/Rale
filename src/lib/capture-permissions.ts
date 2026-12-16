import { Camera } from "expo-camera";

import { SPEECH_AVAILABLE } from "@/lib/speech-available";

/**
 * Asks for the camera, then the microphone and speech recognition together.
 * Returns true only if all of them are allowed. In Expo Go, which has no speech recognition, only the camera is asked for.
 */
export async function requestCapturePermissions(): Promise<boolean> {
  const camera = await Camera.requestCameraPermissionsAsync();
  if (!camera.granted || !SPEECH_AVAILABLE) {
    return camera.granted;
  }
  const { ExpoSpeechRecognitionModule } = await import("expo-speech-recognition");
  const speech = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  return speech.granted;
}
