import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Settings from "@/app/(app)/settings";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock("@/lib/profiles", () => ({ avatarUrl: jest.fn() }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({
    profile: { id: "u1", username: "maya", display_name: "Maya", bio: "", style_tags: [], avatar_path: null },
  }),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const signOut = jest.mocked(supabase.auth.signOut);

test("settings opens my profile", async () => {
  await render(<Settings />);

  fireEvent.press(screen.getByRole("button", { name: "My profile" }));

  expect(router.push).toHaveBeenCalledWith("/profile/maya");
});

test("settings tells me when logging out fails", async () => {
  signOut.mockResolvedValue({ error: new AuthRetryableFetchError("Failed to fetch", 0) });
  await render(<Settings />);

  fireEvent.press(screen.getByRole("button", { name: "Log out" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't log you out. Try again.");
});

test("settings opens Payouts", async () => {
  await render(<Settings />);

  fireEvent.press(screen.getByRole("link", { name: "Payouts" }));

  expect(router.push).toHaveBeenCalledWith("/payouts");
});

test("settings is grouped as in the prototype and opens each page", async () => {
  await render(<Settings />);

  for (const group of ["Account", "Money", "Privacy"]) {
    expect(screen.getByText(group)).toBeOnTheScreen();
  }
  const pages: [string, string][] = [
    ["Name, email and password", "/account"],
    ["Addresses", "/addresses"],
    ["Payment methods", "/payment-methods"],
    ["Blocked accounts", "/blocked-accounts"],
    ["Delete account", "/delete-account"],
  ];
  for (const [label, href] of pages) {
    fireEvent.press(screen.getByRole("link", { name: label }));
    expect(router.push).toHaveBeenCalledWith(href);
  }
});
