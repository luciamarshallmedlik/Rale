import { render, screen } from "@testing-library/react-native";

import Home from "@/app/(app)/index";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("home screen shows the RALE logo and a way to reach settings", async () => {
  await render(<Home />);

  expect(screen.getByRole("header", { name: "RALE" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Settings" })).toBeOnTheScreen();
});
