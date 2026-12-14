import { fireEvent, render, screen } from "@testing-library/react-native";

import AccountScreen from "@/app/(app)/account";
import { changeEmail } from "@/lib/account";
import { setNewPassword } from "@/lib/password-reset";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/account", () => ({ changeEmail: jest.fn() }));
jest.mock("@/lib/password-reset", () => ({ ...jest.requireActual("@/lib/password-reset"), setNewPassword: jest.fn() }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({ session: { user: { email: "maya@example.test" } }, profile: { display_name: "Maya Okafor" } }),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
});

test("I see my name and email, and changing email says to open the link", async () => {
  jest.mocked(changeEmail).mockResolvedValue({ ok: true, value: null });
  await render(<AccountScreen />);

  expect(screen.getByText("Maya Okafor")).toBeOnTheScreen();
  expect(screen.getByText("maya@example.test")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("New email"), " maya.new@example.test ");
  await fireEvent.press(screen.getByRole("button", { name: "Change email" }));

  expect(changeEmail).toHaveBeenCalledWith(" maya.new@example.test ");
  expect(await screen.findByText("We've emailed a link to maya.new@example.test. Your email changes once you open it.")).toBeOnTheScreen();
});

test("a new password has to be long enough and typed twice the same", async () => {
  jest.mocked(setNewPassword).mockResolvedValue({ ok: true, value: null });
  await render(<AccountScreen />);

  await fireEvent.changeText(screen.getByLabelText("New password"), "short");
  await fireEvent.changeText(screen.getByLabelText("Type it again"), "short");
  await fireEvent.press(screen.getByRole("button", { name: "Change password" }));
  expect(await screen.findByText("Use at least 10 characters.")).toBeOnTheScreen();
  expect(setNewPassword).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("New password"), "three random words");
  await fireEvent.changeText(screen.getByLabelText("Type it again"), "three random words");
  await fireEvent.press(screen.getByRole("button", { name: "Change password" }));
  expect(setNewPassword).toHaveBeenCalledWith("three random words");
  expect(await screen.findByText("Your password is changed.")).toBeOnTheScreen();
});

test("a failed email change says why", async () => {
  jest.mocked(changeEmail).mockResolvedValue({ ok: false, message: "That email is already used by another RALE account." });
  await render(<AccountScreen />);

  await fireEvent.changeText(screen.getByLabelText("New email"), "taken@example.test");
  await fireEvent.press(screen.getByRole("button", { name: "Change email" }));

  expect(await screen.findByText("That email is already used by another RALE account.")).toBeOnTheScreen();
});
