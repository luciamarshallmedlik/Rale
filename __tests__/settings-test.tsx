import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Settings from "@/app/(app)/settings";
import { getMutedKinds, setMuted } from "@/lib/notifications";
import { getRulesPublic, setRulesPublic } from "@/lib/rules";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock("@/lib/profiles", () => ({ avatarUrl: jest.fn() }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({
    profile: { id: "u1", username: "maya", display_name: "Maya", bio: "", style_tags: [], avatar_path: null },
  }),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/lib/notifications", () => ({ ...jest.requireActual("@/lib/notifications"), getMutedKinds: jest.fn(), setMuted: jest.fn() }));
jest.mock("@/lib/rules", () => ({ getRulesPublic: jest.fn(), setRulesPublic: jest.fn() }));

beforeEach(() => {
  jest.mocked(getMutedKinds).mockResolvedValue({ ok: true, value: new Set(["post_liked"]) });
  jest.mocked(setMuted).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: false });
  jest.mocked(setRulesPublic).mockResolvedValue({ ok: true, value: null });
});

const signOut = jest.mocked(supabase.auth.signOut);

test("settings opens my profile", async () => {
  await render(<Settings />);

  await fireEvent.press(screen.getByRole("button", { name: "My profile" }));

  expect(router.push).toHaveBeenCalledWith({ pathname: "/profile/[username]", params: { username: "maya", id: "u1" } });
});

test("settings tells me when logging out fails", async () => {
  signOut.mockResolvedValue({ error: new AuthRetryableFetchError("Failed to fetch", 0) });
  await render(<Settings />);

  await fireEvent.press(screen.getByRole("button", { name: "Log out" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't log you out. Try again.");
});

test("settings opens Payouts", async () => {
  await render(<Settings />);

  await fireEvent.press(screen.getByRole("link", { name: "Payouts" }));

  expect(router.push).toHaveBeenCalledWith("/payouts");
});

test("settings is grouped as in the prototype and opens each page", async () => {
  await render(<Settings />);

  for (const group of ["Account", "Money", "Privacy", "Help"]) {
    expect(screen.getByText(group)).toBeOnTheScreen();
  }
  const pages: [string, string][] = [
    ["Name, email and password", "/account"],
    ["Addresses", "/addresses"],
    ["Payment methods", "/payment-methods"],
    ["Blocked accounts", "/blocked-accounts"],
    ["Delete account", "/delete-account"],
    ["Help centre", "/help"],
    ["Terms and privacy", "/terms"],
  ];
  for (const [label, href] of pages) {
    await fireEvent.press(screen.getByRole("link", { name: label }));
    expect(router.push).toHaveBeenCalledWith(href);
  }
});

test("Settings → Privacy publishes my rules or keeps them private", async () => {
  await render(<Settings />);

  const publish = await screen.findByLabelText("Publish my rules on my profile");
  expect(publish).toHaveProp("value", false);
  await fireEvent(publish, "valueChange", true);
  expect(setRulesPublic).toHaveBeenCalledWith("u1", true);
  expect(publish).toHaveProp("value", true);
});

test("if publishing fails, the switch goes back and says why", async () => {
  jest.mocked(setRulesPublic).mockResolvedValue({ ok: false, message: "We couldn't save that. Check your connection and try again." });
  await render(<Settings />);

  const publish = await screen.findByLabelText("Publish my rules on my profile");
  await fireEvent(publish, "valueChange", true);
  expect(await screen.findByText("We couldn't save that. Check your connection and try again.")).toBeOnTheScreen();
  expect(publish).toHaveProp("value", false);
});

test("Settings → Notifications switches social notifications and occasion matches on and off", async () => {
  await render(<Settings />);

  const likes = await screen.findByLabelText("Likes on my posts");
  expect(likes).toHaveProp("value", false);
  const matches = screen.getByLabelText("New pieces for my occasions");
  expect(matches).toHaveProp("value", true);

  await fireEvent(matches, "valueChange", false);
  expect(setMuted).toHaveBeenCalledWith("occasion_match", true);
  expect(matches).toHaveProp("value", false);
  await fireEvent(likes, "valueChange", true);
  expect(setMuted).toHaveBeenCalledWith("post_liked", false);
  expect(screen.getByText("Notifications about orders, payments and disputes always arrive.")).toBeOnTheScreen();
});

test("if a notification setting can't be saved, the switch goes back and says why", async () => {
  jest.mocked(setMuted).mockResolvedValue({ ok: false, message: "We couldn't save that. Check your connection and try again." });
  await render(<Settings />);

  const followers = await screen.findByLabelText("New followers");
  await fireEvent(followers, "valueChange", false);
  expect(await screen.findByText("We couldn't save that. Check your connection and try again.")).toBeOnTheScreen();
  expect(followers).toHaveProp("value", true);
});
