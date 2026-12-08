import { render, screen } from "@testing-library/react-native";

import Home from "@/app/(app)/index";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: jest.fn() } } }));

test("home screen shows the RALE logo", async () => {
  await render(<Home />);

  expect(screen.getByRole("header", { name: "RALE" })).toBeOnTheScreen();
});
