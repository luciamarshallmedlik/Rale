import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import EditProfile from "@/app/(app)/edit-profile";
import { type Profile, updateProfile } from "@/lib/profiles";

const maya: Profile = {
  id: "maya-id",
  username: "maya",
  display_name: "Maya Okafor",
  bio: "",
  style_tags: [],
  avatar_path: null,
  seller_kind: null,
  is_verified_brand: false,
};

const mockRefreshProfile = jest.fn();

jest.mock("@/lib/profiles", () => ({
  ...jest.requireActual("@/lib/profiles"),
  updateProfile: jest.fn(),
  replaceAvatar: jest.fn(),
}));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ profile: maya, refreshProfile: mockRefreshProfile }) }));
jest.mock("expo-router", () => ({ router: { replace: jest.fn(), back: jest.fn() } }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));

const update = jest.mocked(updateProfile);

beforeEach(() => {
  jest.clearAllMocks();
});

test("the form starts with my current details", async () => {
  await render(<EditProfile />);

  expect(screen.getByLabelText("Display name")).toHaveDisplayValue("Maya Okafor");
  expect(screen.getByLabelText("Username")).toHaveDisplayValue("maya");
});

test("saving sends my changes with tags split out, then shows my profile", async () => {
  update.mockResolvedValue({ ok: true, value: null });
  await render(<EditProfile />);

  await fireEvent.changeText(screen.getByLabelText("Bio"), "Colour first.");
  await fireEvent.changeText(screen.getByLabelText("Style tags (up to 3, separated by commas)"), "Colour, Tailoring");
  await fireEvent.changeText(screen.getByLabelText("Username"), "Maya.O");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));

  expect(update).toHaveBeenCalledWith("maya-id", {
    username: "Maya.O",
    display_name: "Maya Okafor",
    bio: "Colour first.",
    style_tags: ["Colour", "Tailoring"],
  });
  expect(mockRefreshProfile).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith("/profile/maya.o");
});

test("a rejected change shows why and stays on the form", async () => {
  update.mockResolvedValue({ ok: false, message: "That username is taken." });
  await render(<EditProfile />);

  await fireEvent.press(screen.getByRole("button", { name: "Save" }));

  expect(screen.getByRole("alert")).toHaveTextContent("That username is taken.");
  expect(router.replace).not.toHaveBeenCalled();
});
