import { fireEvent, render, screen } from "@testing-library/react-native";

import BlockedAccountsScreen from "@/app/(app)/blocked-accounts";
import { getBlockedAccounts, setBlocked } from "@/lib/messages";

jest.mock("@/lib/messages", () => ({ getBlockedAccounts: jest.fn(), setBlocked: jest.fn() }));
jest.mock("@/lib/profiles", () => ({ avatarUrl: jest.fn() }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { back: jest.fn(), canGoBack: jest.fn(), push: jest.fn(), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

test("I see who I've blocked and can unblock them", async () => {
  jest.mocked(getBlockedAccounts).mockResolvedValue({
    ok: true,
    value: [{ id: "hattie-id", username: "hattieblake", display_name: "Hattie Blake", avatar_path: null }],
  });
  jest.mocked(setBlocked).mockResolvedValue({ ok: true, value: null });
  await render(<BlockedAccountsScreen />);

  expect(await screen.findByText("@hattieblake")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Unblock" }));

  expect(setBlocked).toHaveBeenCalledWith("hattie-id", false);
  expect(await screen.findByText("You haven't blocked anyone.")).toBeOnTheScreen();
});

test("a list that won't load says so", async () => {
  jest.mocked(getBlockedAccounts).mockResolvedValue({ ok: false, message: "We couldn't load this." });
  await render(<BlockedAccountsScreen />);

  expect(await screen.findByText("We couldn't load this.")).toBeOnTheScreen();
});
