import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Welcome from "@/app/(auth)/welcome";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("the welcome screen shows the RALE logo and leads to creating an account or logging in", async () => {
  await render(<Welcome />);

  expect(screen.getByRole("header", { name: "RALE" })).toBeOnTheScreen();
  expect(screen.queryByText("Dress from what already exists")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
  expect(router.push).toHaveBeenCalledWith("/sign-up");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
  expect(router.push).toHaveBeenCalledWith("/log-in");
});
