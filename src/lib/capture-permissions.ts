import { Camera } from "expo-camera";
import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";

/**
 * Asks for the camera, then the microphone and speech recognition together.
 * Returns true only if all of them are allowed.
 */
export async function requestCapturePermissions(): Promise<boolean> {
  const camera = await Camera.requestCameraPermissionsAsync();
  if (!camera.granted) {
    return false;
  }
  const speech = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  return speech.granted;
}
