import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { BackButton } from "@/components/back-button";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: jest.fn(), replace: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
});

test("Back returns to the previous screen", async () => {
  jest.mocked(router.canGoBack).mockReturnValue(true);
  await render(<BackButton />);

  await fireEvent.press(screen.getByRole("button", { name: "Back" }));

  expect(router.back).toHaveBeenCalled();
});

test("Back on a page opened straight from a link goes Home instead of doing nothing", async () => {
  jest.mocked(router.canGoBack).mockReturnValue(false);
  await render(<BackButton />);

  await fireEvent.press(screen.getByRole("button", { name: "Back" }));

  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith("/");
});
