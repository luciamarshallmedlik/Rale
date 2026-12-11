import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { BagButton } from "@/components/bag-button";
import { useBagCount } from "@/lib/bag";

jest.unmock("@/components/bag-button");
jest.mock("@/lib/bag", () => ({ useBagCount: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("the header bag shows how many pieces are in it and opens the bag", async () => {
  jest.mocked(useBagCount).mockReturnValue(3);
  await render(<BagButton />);

  await fireEvent.press(screen.getByRole("button", { name: "Bag, 3 pieces" }));

  expect(screen.getByText("3")).toBeOnTheScreen();
  expect(router.push).toHaveBeenCalledWith("/bag");
});

test("an empty bag shows no count", async () => {
  jest.mocked(useBagCount).mockReturnValue(0);
  await render(<BagButton />);

  expect(screen.getByRole("button", { name: "Bag" })).toBeOnTheScreen();
  expect(screen.queryByText("0")).toBeNull();
});
