import { fireEvent, render, screen } from "@testing-library/react-native";

import BrandsScreen from "@/app/admin/brands";
import { type AdminBrand, getAdminBrands, setBrandBan, TeamRoleContext } from "@/lib/admin";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/admin", () => ({ ...jest.requireActual("@/lib/admin"), getAdminBrands: jest.fn(), setBrandBan: jest.fn() }));

const ganni: AdminBrand = { id: 5, name: "Ganni", is_banned: false, ban_reason: "", live_listings: 12 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAdminBrands).mockResolvedValue({ ok: true, value: [ganni] });
  jest.mocked(setBrandBan).mockResolvedValue({ ok: true, value: null });
});

test("an admin bans a brand with a reason", async () => {
  await render(
    <TeamRoleContext value="admin">
      <BrandsScreen />
    </TeamRoleContext>,
  );

  expect(await screen.findByText("12 live listings")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Ban Ganni" }));
  expect(screen.getByText("Write why you're banning Ganni first.")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Reason, shown to affected sellers"), "Counterfeits");
  await fireEvent.press(screen.getByRole("button", { name: "Ban Ganni" }));

  expect(setBrandBan).toHaveBeenCalledWith(5, true, "Counterfeits");
});

test("a moderator sees the list but can't ban", async () => {
  await render(
    <TeamRoleContext value="moderator">
      <BrandsScreen />
    </TeamRoleContext>,
  );

  expect(await screen.findByText("Ganni")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Ban Ganni" })).not.toBeOnTheScreen();
});
