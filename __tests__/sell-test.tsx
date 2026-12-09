import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, Platform } from "react-native";

import Sell from "@/app/(app)/sell";
import { requestCapturePermissions } from "@/lib/capture-permissions";

jest.mock("@/lib/capture-permissions", () => ({ requestCapturePermissions: jest.fn() }));
jest.mock("@/lib/use-capture-uploads", () => ({ useCaptureUploads: () => ({ waiting: 0, error: null }) }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("react-native-qrcode-svg", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return ({ value }: { value: string }) => <Text>QR code for {value}</Text>;
});
jest.mock("@/lib/drafts", () => ({ getDrafts: jest.fn().mockResolvedValue({ ok: true, value: [] }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const originalOS = Platform.OS;
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  Platform.OS = originalOS;
});

test("on a phone, Sell in one upload asks for permission and opens the camera", async () => {
  Platform.OS = "ios";
  jest.mocked(requestCapturePermissions).mockResolvedValue(true);
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));

  expect(requestCapturePermissions).toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith("/capture");
});

test("if I refuse permission, I see how to turn it on in my phone settings", async () => {
  Platform.OS = "android";
  jest.mocked(requestCapturePermissions).mockResolvedValue(false);
  const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));

  expect(await screen.findByText(/You can turn them on in your phone's settings/)).toBeOnTheScreen();
  expect(router.push).not.toHaveBeenCalledWith("/capture");
  await fireEvent.press(screen.getByRole("button", { name: "Open settings" }));
  expect(openSettings).toHaveBeenCalled();
});

test("on the web, Sell in one upload shows a QR code to open the phone app", async () => {
  Platform.OS = "web";
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));

  expect(screen.getByText("Open the app on your phone to film your pieces.")).toBeOnTheScreen();
  expect(screen.getByText("QR code for rale://capture")).toBeOnTheScreen();
  expect(requestCapturePermissions).not.toHaveBeenCalled();
});
