import { PostgrestError } from "@supabase/supabase-js";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import FinishProfile from "@/app/finish-profile";
import { supabase } from "@/lib/supabase";

const mockRefreshProfile = jest.fn();

jest.mock("@/lib/supabase", () => ({
  supabase: { rpc: jest.fn(), auth: { signOut: jest.fn() } },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({ refreshProfile: mockRefreshProfile }),
}));

const rpc = jest.mocked(supabase.rpc);
const signOut = jest.mocked(supabase.auth.signOut);

beforeEach(() => {
  jest.clearAllMocks();
});

async function fillIn({ acceptTerms = true, year = "1995" } = {}) {
  await fireEvent.changeText(screen.getByLabelText("Username"), "maya");
  await fireEvent.changeText(screen.getByLabelText("Display name"), "Maya Okafor");
  await fireEvent.changeText(screen.getByLabelText("Day"), "7");
  await fireEvent.changeText(screen.getByLabelText("Month"), "3");
  await fireEvent.changeText(screen.getByLabelText("Year"), year);
  if (acceptTerms) {
    await fireEvent(screen.getByLabelText("I agree to the Terms and Privacy policy"), "valueChange", true);
  }
}

function resolveRpc(data: string) {
  rpc.mockResolvedValue({ success: true, data, error: null, count: null, status: 200, statusText: "OK" });
}

function rejectRpc(code: string, message: string) {
  const error = new PostgrestError({ code, message, details: "", hint: "" });
  rpc.mockResolvedValue({ success: false, data: null, error, count: null, status: 400, statusText: "Bad Request" });
}

test("a valid profile is sent to the server and the app moves on", async () => {
  resolveRpc("created");
  await render(<FinishProfile />);

  await fillIn();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(rpc).toHaveBeenCalledWith("complete_sign_up", {
    p_username: "maya",
    p_display_name: "Maya Okafor",
    p_date_of_birth: "1995-03-07",
    p_accepted_terms: true,
  });
  expect(mockRefreshProfile).toHaveBeenCalled();
});

test("someone under 18 is told RALE is 18+ and signed out", async () => {
  resolveRpc("under_18");
  signOut.mockResolvedValue({ error: null });
  await render(<FinishProfile />);

  await fillIn({ year: "2015" });
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(screen.getByText(/RALE is for people aged 18 and over/)).toBeOnTheScreen();
  expect(mockRefreshProfile).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "OK" }));
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
});

test("a taken username shows a clear message", async () => {
  rejectRpc("23505", "That username is taken.");
  await render(<FinishProfile />);

  await fillIn();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(screen.getByRole("alert")).toHaveTextContent("That username is taken.");
});

test("terms must be accepted before anything is sent", async () => {
  await render(<FinishProfile />);

  await fillIn({ acceptTerms: false });
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(screen.getByRole("alert")).toHaveTextContent("You need to accept the Terms and Privacy policy.");
  expect(rpc).not.toHaveBeenCalled();
});

test("an impossible date of birth is rejected before anything is sent", async () => {
  await render(<FinishProfile />);

  await fillIn();
  await fireEvent.changeText(screen.getByLabelText("Day"), "31");
  await fireEvent.changeText(screen.getByLabelText("Month"), "2");
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid date of birth.");
  expect(rpc).not.toHaveBeenCalled();
});

test("an unexpected server error shows a general message", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  rejectRpc("PGRST000", "connection refused");
  await render(<FinishProfile />);

  await fillIn();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
});

test("I can read the Terms and the Privacy policy before agreeing", async () => {
  await render(<FinishProfile />);

  await fireEvent.press(screen.getByRole("link", { name: "Terms" }));
  expect(router.push).toHaveBeenCalledWith("/terms");
  await fireEvent.press(screen.getByRole("link", { name: "Privacy policy" }));
  expect(router.push).toHaveBeenCalledWith("/privacy");
});
