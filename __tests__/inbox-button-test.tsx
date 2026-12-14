import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { InboxButton } from "@/components/inbox-button";
import { useUnreadCount } from "@/lib/notifications";

jest.unmock("@/components/inbox-button");
jest.mock("@/lib/notifications", () => ({ useUnreadCount: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("the header inbox shows how many notifications are unread and opens the inbox", async () => {
  jest.mocked(useUnreadCount).mockReturnValue(2);
  await render(<InboxButton />);

  await fireEvent.press(screen.getByRole("button", { name: "Inbox, 2 unread" }));

  expect(screen.getByText("2")).toBeOnTheScreen();
  expect(router.push).toHaveBeenCalledWith("/inbox");
});

test("nothing unread shows no count", async () => {
  jest.mocked(useUnreadCount).mockReturnValue(0);
  await render(<InboxButton />);

  expect(screen.getByRole("button", { name: "Inbox" })).toBeOnTheScreen();
  expect(screen.queryByText("0")).toBeNull();
});
