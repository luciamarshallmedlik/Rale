import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import ForgotPassword from "@/app/(auth)/forgot-password";
import LogIn from "@/app/(auth)/log-in";
import ResetPassword from "@/app/reset-password";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { resetPasswordForEmail: jest.fn(), exchangeCodeForSession: jest.fn(), updateUser: jest.fn(), signOut: jest.fn() },
  },
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ passwordChanged: "yes" }),
  Link: ({ children }: { children: string }) => {
    const { Text } = jest.requireActual("react-native");
    return <Text>{children}</Text>;
  },
}));

let mockLinkingUrl: string | null = null;
jest.mock("expo-linking", () => ({
  createURL: (path: string) => `rale://${path.replace(/^\//, "")}`,
  useLinkingURL: () => mockLinkingUrl,
}));

const auth = jest.mocked(supabase.auth);
const noError = { data: {}, error: null } as never;
const authError = (code: string, status: number, message = "") => ({ data: {}, error: { code, status, message } }) as never;
const RESET_LINK = "rale://reset-password?code=one-time-code";
const EXPIRED_LINK = "rale://reset-password?error=access_denied&error_code=otp_expired";
const GOOD_PASSWORD = "linen wool cotton";

async function choosePassword(password: string, repeated = password) {
  await fireEvent.changeText(await screen.findByLabelText("New password"), password);
  await fireEvent.changeText(screen.getByLabelText("Type it again"), repeated);
  await fireEvent.press(screen.getByRole("button", { name: "Save new password" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLinkingUrl = null;
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  auth.exchangeCodeForSession.mockResolvedValue(noError);
  auth.updateUser.mockResolvedValue(noError);
  auth.signOut.mockResolvedValue(noError);
});

test("asking for a reset emails a link back into the app", async () => {
  auth.resetPasswordForEmail.mockResolvedValue(noError);
  await render(<ForgotPassword />);

  await fireEvent.changeText(screen.getByLabelText("Email"), " maya@example.com ");
  await fireEvent.press(screen.getByRole("button", { name: "Send link" }));

  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("maya@example.com", { redirectTo: "rale://reset-password" });
  expect(await screen.findByRole("header", { name: "Check your email" })).toBeOnTheScreen();
  expect(screen.getByText(/Open it on this phone or browser within 30 minutes/)).toBeOnTheScreen();
});

test("too many reset requests are explained", async () => {
  auth.resetPasswordForEmail.mockResolvedValue(authError("over_email_send_rate_limit", 429));
  await render(<ForgotPassword />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "maya@example.com");
  await fireEvent.press(screen.getByRole("button", { name: "Send link" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Too many emails sent. Wait a few minutes and try again.");
});

test("a new password signs out every device, so I log in again with it", async () => {
  mockLinkingUrl = RESET_LINK;
  await render(<ResetPassword />);

  await choosePassword(GOOD_PASSWORD);

  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("one-time-code", undefined);
  expect(auth.updateUser).toHaveBeenCalledWith({ password: GOOD_PASSWORD });
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "global" });
  expect(router.replace).toHaveBeenCalledWith({ pathname: "/log-in", params: { passwordChanged: "yes" } });
});

test("the link's flow id is passed on, so the right secret is found after the address bar is cleared", async () => {
  mockLinkingUrl = "rale://reset-password?sb_flow_id=0123456789abcdef0123456789abcdef&code=one-time-code";
  await render(<ResetPassword />);

  await choosePassword(GOOD_PASSWORD);

  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("one-time-code", {
    flowId: "0123456789abcdef0123456789abcdef",
  });
});

test("a link opened on a different device explains where to open it", async () => {
  mockLinkingUrl = RESET_LINK;
  auth.exchangeCodeForSession.mockResolvedValue(authError("pkce_code_verifier_not_found", 400));
  await render(<ResetPassword />);

  expect(await screen.findByRole("alert")).toHaveTextContent(/^Open the link on the same phone or browser/);
  expect(screen.queryByLabelText("New password")).not.toBeOnTheScreen();
});

test("an expired link says so and offers a new one", async () => {
  mockLinkingUrl = EXPIRED_LINK;
  await render(<ResetPassword />);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That link has expired or has already been used. Ask for a new one.",
  );
  expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Ask for a new link" }));
  expect(router.replace).toHaveBeenCalledWith("/forgot-password");
});

test("a short password or two that don't match are caught before saving", async () => {
  mockLinkingUrl = RESET_LINK;
  await render(<ResetPassword />);

  await choosePassword("short");
  expect(screen.getByRole("alert")).toHaveTextContent("Use at least 10 characters.");

  await choosePassword(GOOD_PASSWORD, "linen wool cottno");
  expect(screen.getByRole("alert")).toHaveTextContent("The two passwords don't match.");
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test("a password the server refuses is explained so I can try another", async () => {
  mockLinkingUrl = RESET_LINK;
  auth.updateUser.mockResolvedValueOnce(authError("same_password", 422));
  await render(<ResetPassword />);

  await choosePassword(GOOD_PASSWORD);
  expect(await screen.findByRole("alert")).toHaveTextContent("That's your current password. Choose a different one.");
  expect(auth.signOut).not.toHaveBeenCalled();
});

test("if signing out everywhere fails, trying again doesn't change the password twice", async () => {
  mockLinkingUrl = RESET_LINK;
  auth.signOut.mockResolvedValueOnce(authError("unexpected_failure", 500));
  await render(<ResetPassword />);

  await choosePassword(GOOD_PASSWORD);
  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't sign you out everywhere/);

  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

  expect(auth.updateUser).toHaveBeenCalledTimes(1);
  expect(auth.signOut).toHaveBeenCalledTimes(2);
  expect(router.replace).toHaveBeenCalledWith({ pathname: "/log-in", params: { passwordChanged: "yes" } });
});

test("after a reset, Log in asks for the new password", async () => {
  await render(<LogIn />);

  expect(screen.getByRole("alert")).toHaveTextContent("Your password is changed. Log in with your new password.");
});
