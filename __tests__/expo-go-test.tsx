import { render, screen } from "@testing-library/react-native";

import Capture from "@/app/capture";
import { requestCapturePermissions } from "@/lib/capture-permissions";

// Expo Go doesn't include the phone's speech recognition, so loading it throws.
jest.mock("expo-speech-recognition", () => {
  throw new Error("Cannot find native module 'ExpoSpeechRecognition'");
});
jest.mock("@/lib/speech-available", () => ({ SPEECH_AVAILABLE: false }));
jest.mock("expo-camera", () => ({ Camera: { requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })) } }));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() }, Redirect: () => null, useLocalSearchParams: () => ({ for: "wardrobe" }) }));

test("in Expo Go, pages that offer filming still load, and asking to film only needs the camera", async () => {
  expect(await requestCapturePermissions()).toBe(true);
});

test("in Expo Go, the camera says filming needs the RALE app instead of crashing", async () => {
  await render(<Capture />);

  expect(screen.getByText("Filming with your voice needs the RALE app. It isn't available in Expo Go.")).toBeOnTheScreen();
});
