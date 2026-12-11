import { fireEvent, render, screen } from "@testing-library/react-native";

import ProfileScreen from "@/app/(app)/profile/[username]";
import { isBlockedByMe, setBlocked } from "@/lib/messages";
import { getProfileByUsername, type Profile } from "@/lib/profiles";

const hattie: Profile = {
  id: "hattie-id",
  username: "hattieblake",
  display_name: "Hattie Blake",
  bio: "Soft, bright, handmade.",
  style_tags: ["Knitwear"],
  avatar_path: null,
  seller_kind: null,
  is_verified_brand: false,
};

let mockOwnProfile: Profile | null = null;

jest.mock("@/lib/profiles", () => ({ getProfileByUsername: jest.fn(), avatarUrl: jest.fn() }));
jest.mock("@/lib/messages", () => ({ isBlockedByMe: jest.fn(), setBlocked: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ profile: mockOwnProfile }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ username: "hattieblake" }),
}));

const getProfile = jest.mocked(getProfileByUsername);

beforeEach(() => {
  jest.clearAllMocks();
  mockOwnProfile = null;
  jest.mocked(isBlockedByMe).mockResolvedValue({ ok: true, value: false });
  jest.mocked(setBlocked).mockResolvedValue({ ok: true, value: null });
});

test("a profile shows the name, username, style tags and bio", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("header", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(screen.getByText("@hattieblake")).toBeOnTheScreen();
  expect(screen.getByText("Knitwear")).toBeOnTheScreen();
  expect(screen.getByText("Soft, bright, handmade.")).toBeOnTheScreen();
  expect(screen.getByLabelText("Hattie Blake has no profile photo")).toBeOnTheScreen();
});

test("someone else's profile has no edit button", async () => {
  mockOwnProfile = { ...hattie, id: "someone-else", username: "maya" };
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  await screen.findByRole("header", { name: "Hattie Blake" });
  expect(screen.queryByRole("button", { name: "Edit profile" })).not.toBeOnTheScreen();
});

test("my own profile has an edit button", async () => {
  mockOwnProfile = hattie;
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("button", { name: "Edit profile" })).toBeOnTheScreen();
});

test("an unknown username says no one has it", async () => {
  getProfile.mockResolvedValue({ ok: true, value: null });
  await render(<ProfileScreen />);

  expect(await screen.findByText("There's no one with the username @hattieblake.")).toBeOnTheScreen();
});

test("a loading failure shows the error", async () => {
  getProfile.mockResolvedValue({ ok: false, message: "Something went wrong. Try again." });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
});

test("I can block someone from their profile, after being told what it does, and unblock them", async () => {
  mockOwnProfile = { ...hattie, id: "someone-else", username: "maya" };
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Block" }));
  expect(screen.getByText(/They won't be able to see your profile or listings, message you or make offers./)).toBeOnTheScreen();
  expect(setBlocked).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Block" }));
  expect(setBlocked).toHaveBeenCalledWith("hattie-id", true);

  await fireEvent.press(await screen.findByRole("button", { name: "Unblock" }));
  expect(setBlocked).toHaveBeenCalledWith("hattie-id", false);
  expect(await screen.findByRole("button", { name: "Block" })).toBeOnTheScreen();
});

test("my own profile has no block button", async () => {
  mockOwnProfile = hattie;
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  await screen.findByRole("button", { name: "Edit profile" });
  expect(screen.queryByRole("button", { name: "Block" })).not.toBeOnTheScreen();
});
