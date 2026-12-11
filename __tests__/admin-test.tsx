import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";

import AdminLayout from "@/app/admin/_layout";
import TeamScreen from "@/app/admin/team";
import { getMyTeamRole, getTeam, setTeamMember, type TeamMember, TeamRoleContext } from "@/lib/admin";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/admin", () => ({
  ...jest.requireActual("@/lib/admin"),
  getMyTeamRole: jest.fn(),
  getTeam: jest.fn(),
  setTeamMember: jest.fn(),
  removeTeamMember: jest.fn(),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => "/admin/team",
  Slot: () => {
    const { Text: MockText } = jest.requireActual<typeof import("react-native")>("react-native");
    return <MockText>Admin page</MockText>;
  },
}));

const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = "web";
});
afterEach(() => {
  Platform.OS = originalOS;
});

const ana: TeamMember = { user_id: "ana-id", username: "ana", display_name: "Ana Reyes", role: "moderator", created_at: "2026-12-11T10:00:00Z" };

test("people off the team are told the admin app is for the RALE team", async () => {
  jest.mocked(getMyTeamRole).mockResolvedValue({ ok: true, value: null });
  await render(<AdminLayout />);

  expect(await screen.findByText("This page is for the RALE team.")).toBeOnTheScreen();
  expect(screen.queryByText("Admin page")).not.toBeOnTheScreen();
});

test("a moderator gets the admin app without the admin only sections", async () => {
  jest.mocked(getMyTeamRole).mockResolvedValue({ ok: true, value: "moderator" });
  await render(<AdminLayout />);

  expect(await screen.findByText("Admin page")).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "Team" })).toBeOnTheScreen();
  expect(screen.queryByRole("link", { name: "Audit log" })).not.toBeOnTheScreen();
});

test("an admin also sees the audit log", async () => {
  jest.mocked(getMyTeamRole).mockResolvedValue({ ok: true, value: "admin" });
  await render(<AdminLayout />);

  expect(await screen.findByRole("link", { name: "Audit log" })).toBeOnTheScreen();
});

test("on a phone, the admin app says to use the web", async () => {
  Platform.OS = "ios";
  jest.mocked(getMyTeamRole).mockResolvedValue({ ok: true, value: "admin" });
  await render(<AdminLayout />);

  expect(screen.getByText("The admin app is on the web. Open RALE in a browser to use it.")).toBeOnTheScreen();
});

test("an admin adds a moderator with a reason", async () => {
  jest.mocked(getTeam).mockResolvedValue({ ok: true, value: [ana] });
  jest.mocked(setTeamMember).mockResolvedValue({ ok: true, value: null });
  await render(
    <TeamRoleContext value="admin">
      <TeamScreen />
    </TeamRoleContext>,
  );

  expect(await screen.findByText(/Ana Reyes/)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Username"), "@sam");
  await fireEvent.changeText(screen.getByLabelText("Reason"), "Joining to moderate");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));

  expect(setTeamMember).toHaveBeenCalledWith("@sam", "moderator", "Joining to moderate");
});

test("a moderator sees the team but can't change it", async () => {
  jest.mocked(getTeam).mockResolvedValue({ ok: true, value: [ana] });
  await render(
    <TeamRoleContext value="moderator">
      <TeamScreen />
    </TeamRoleContext>,
  );

  expect(await screen.findByText(/Ana Reyes/)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Save" })).not.toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Remove" })).not.toBeOnTheScreen();
});
