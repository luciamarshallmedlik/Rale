import { fireEvent, render, screen } from "@testing-library/react-native";

import RemovedScreen from "@/app/admin/removed";
import { banAccount, getRemoved, type RemovedItem, restore, TeamRoleContext } from "@/lib/admin";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/admin", () => ({ ...jest.requireActual("@/lib/admin"), getRemoved: jest.fn(), restore: jest.fn(), banAccount: jest.fn() }));

const suspended: RemovedItem = {
  kind: "profile",
  target_id: "user-id",
  summary: "Hattie",
  owner_username: "hattie",
  since: "2026-12-11T10:00:00Z",
  banned: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(banAccount).mockResolvedValue({ ok: true, value: null });
  jest.mocked(restore).mockResolvedValue({ ok: true, value: null });
});

test("an admin bans a suspended account for good, with a reason", async () => {
  jest.mocked(getRemoved).mockResolvedValue({ ok: true, value: [suspended] });
  await render(
    <TeamRoleContext value="admin">
      <RemovedScreen />
    </TeamRoleContext>,
  );

  await fireEvent.press(await screen.findByRole("button", { name: "Ban @hattie for good" }));
  expect(screen.getByText("Write the reason first. It goes in the audit log.")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Reason"), "Repeated counterfeits");
  await fireEvent.press(screen.getByRole("button", { name: "Ban @hattie for good" }));

  expect(banAccount).toHaveBeenCalledWith("user-id", "Repeated counterfeits");
});

test("moderators can restore but not ban, and banned accounts can't be restored", async () => {
  jest.mocked(getRemoved).mockResolvedValue({
    ok: true,
    value: [suspended, { ...suspended, target_id: "banned-id", summary: "Spam shop", owner_username: "spam", banned: true }],
  });
  await render(
    <TeamRoleContext value="moderator">
      <RemovedScreen />
    </TeamRoleContext>,
  );

  expect(await screen.findByText("Banned: Spam shop")).toBeOnTheScreen();
  expect(screen.getAllByRole("button", { name: "Restore" })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /for good/ })).toBeNull();
});
