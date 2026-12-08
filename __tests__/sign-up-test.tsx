import { AuthApiError } from "@supabase/supabase-js";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";

import SignUp from "@/app/(auth)/sign-up";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signUp: jest.fn() } } }));
jest.mock("expo-router", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Link: ({ children }: { children: ReactNode }) => <Text>{children}</Text> };
});

const signUp = jest.mocked(supabase.auth.signUp);

function resolveSignUpWithoutSession() {
  signUp.mockResolvedValue({ data: { user: null, session: null }, error: null });
}

function rejectSignUp(code: string, message: string) {
  signUp.mockResolvedValue({ data: { user: null, session: null }, error: new AuthApiError(message, 400, code) });
}

async function submit(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText("Email"), email);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
}

beforeEach(() => {
  jest.clearAllMocks();
});

test("signing up sends the email without surrounding spaces", async () => {
  resolveSignUpWithoutSession();
  await render(<SignUp />);

  await submit("  maya@example.com ", "a-long-password");

  expect(signUp).toHaveBeenCalledWith({ email: "maya@example.com", password: "a-long-password" });
});

test("an email that's already registered shows a link to log in", async () => {
  rejectSignUp("user_already_exists", "User already registered");
  await render(<SignUp />);

  await submit("maya@example.com", "a-long-password");

  expect(screen.getByRole("alert")).toHaveTextContent(/already an account with this email/);
  expect(screen.getByText("Log in instead")).toBeOnTheScreen();
});

test("when email confirmation is required, the user is told to check their email", async () => {
  resolveSignUpWithoutSession();
  await render(<SignUp />);

  await submit("maya@example.com", "a-long-password");

  expect(screen.getByText(/We've sent a link to maya@example.com/)).toBeOnTheScreen();
});

test("other sign-up errors show the server's message", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  rejectSignUp("weak_password", "Password should be at least 6 characters.");
  await render(<SignUp />);

  await submit("maya@example.com", "abc");

  expect(screen.getByRole("alert")).toHaveTextContent("Password should be at least 6 characters.");
});
