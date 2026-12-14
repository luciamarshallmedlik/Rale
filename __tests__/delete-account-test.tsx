import { fireEvent, render, screen } from "@testing-library/react-native";

import DeleteAccountScreen from "@/app/(app)/delete-account";
import { deleteMyAccount, getDeletionBlockers } from "@/lib/account-deletion";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock("@/lib/account-deletion", () => ({ getDeletionBlockers: jest.fn(), deleteMyAccount: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
});

test("while an order is open, I see what has to finish and can't delete", async () => {
  jest.mocked(getDeletionBlockers).mockResolvedValue({ ok: true, value: ["You have an order that hasn't been delivered yet."] });
  await render(<DeleteAccountScreen />);

  expect(await screen.findByText("You have an order that hasn't been delivered yet.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Delete account" })).not.toBeOnTheScreen();
});

test("I confirm before my account is deleted, and then I'm signed out", async () => {
  jest.mocked(getDeletionBlockers).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(deleteMyAccount).mockResolvedValue({ ok: true, value: null });
  await render(<DeleteAccountScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Delete account" }));
  expect(deleteMyAccount).not.toHaveBeenCalled();
  expect(screen.getByText("This can't be undone. Delete your account?")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Delete my account" }));

  expect(deleteMyAccount).toHaveBeenCalled();
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});

test("I can change my mind", async () => {
  jest.mocked(getDeletionBlockers).mockResolvedValue({ ok: true, value: [] });
  await render(<DeleteAccountScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Delete account" }));
  await fireEvent.press(screen.getByRole("button", { name: "Keep my account" }));

  expect(deleteMyAccount).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Delete account" })).toBeOnTheScreen();
});

test("a failed deletion says so and keeps me signed in", async () => {
  jest.mocked(getDeletionBlockers).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(deleteMyAccount).mockResolvedValue({ ok: false, message: "We couldn't delete your account. Try again." });
  await render(<DeleteAccountScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Delete account" }));
  await fireEvent.press(screen.getByRole("button", { name: "Delete my account" }));

  expect(await screen.findByText("We couldn't delete your account. Try again.")).toBeOnTheScreen();
  expect(supabase.auth.signOut).not.toHaveBeenCalled();
});
