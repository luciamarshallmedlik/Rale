import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { SellTabButton } from "@/components/sell-tab-button";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("the Sell button in the middle of the bottom bar opens the camera", async () => {
  await render(<SellTabButton />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell" }));

  expect(router.push).toHaveBeenCalledWith("/capture");
});
