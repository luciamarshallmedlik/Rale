import { render, screen } from "@testing-library/react-native";

import Home from "@/app/(app)/index";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({
    profile: { id: "u1", username: "maya", display_name: "Maya", bio: "", style_tags: [], avatar_path: null },
  }),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("home screen shows the RALE logo and a way to reach my profile", async () => {
  await render(<Home />);

  expect(screen.getByRole("header", { name: "RALE" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "My profile" })).toBeOnTheScreen();
});
