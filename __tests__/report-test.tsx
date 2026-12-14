import { fireEvent, render, screen } from "@testing-library/react-native";

import ReportScreen from "@/app/(app)/report";
import ReportsScreen from "@/app/admin/reports";
import { decideReport, getHeldPostPhotos, getModerationQueue, type QueuedReport, reviewHeldPost } from "@/lib/admin";
import { reportContent } from "@/lib/reports";

const mockParams: { kind: string; id: string; name?: string } = { kind: "listing", id: "listing-id", name: "Velvet blazer" };

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/reports", () => ({ ...jest.requireActual("@/lib/reports"), reportContent: jest.fn() }));
jest.mock("@/lib/admin", () => ({
  ...jest.requireActual("@/lib/admin"),
  getModerationQueue: jest.fn(),
  decideReport: jest.fn(),
  getHeldPostPhotos: jest.fn(),
  reviewHeldPost: jest.fn(),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test("I report a listing as counterfeit with some detail and I'm thanked", async () => {
  jest.mocked(reportContent).mockResolvedValue({ ok: true, value: null });
  await render(<ReportScreen />);

  expect(screen.getByRole("header", { name: "Report this listing" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(await screen.findByText("Choose a reason.")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Fake or counterfeit" }));
  await fireEvent.changeText(screen.getByLabelText("Anything else we should know (optional)"), "Logo looks off");
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));

  expect(reportContent).toHaveBeenCalledWith("listing", "listing-id", "counterfeit", "Logo looks off");
  expect(await screen.findByText(/Thanks for telling us./)).toBeOnTheScreen();
});

const report: QueuedReport = {
  report_id: "report-id",
  kind: "listing",
  target_id: "listing-id",
  summary: "Velvet blazer, Barely worn",
  owner_id: "seller-id",
  owner_username: "hattie",
  reason: "counterfeit",
  detail: "Logo looks off",
  reporter_username: "maya",
  reports_on_target: 2,
  owner_suspended: false,
  created_at: "2026-12-11T10:00:00Z",
};

test("a moderator removes a reported listing, but only with a reason", async () => {
  jest.mocked(getModerationQueue).mockResolvedValue({ ok: true, value: [report] });
  jest.mocked(decideReport).mockResolvedValue({ ok: true, value: null });
  await render(<ReportsScreen />);

  expect(await screen.findByText("Listing by @hattie, reported 2 times")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Remove listing" }));
  expect(screen.getByText(/Write the reason first./)).toBeOnTheScreen();
  expect(decideReport).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("Reason for the decision"), "Counterfeit brand");
  await fireEvent.press(screen.getByRole("button", { name: "Remove listing" }));
  expect(decideReport).toHaveBeenCalledWith("report-id", "remove", "Counterfeit brand");
});

test("a reported account can be warned or suspended, not removed", async () => {
  jest.mocked(getModerationQueue).mockResolvedValue({ ok: true, value: [{ ...report, kind: "profile" }] });
  await render(<ReportsScreen />);

  expect(await screen.findByRole("button", { name: "Suspend @hattie" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Warn @hattie" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeOnTheScreen();
});

test("a moderator sees a held post's photos and publishes it with a reason", async () => {
  jest.mocked(getModerationQueue).mockResolvedValue({
    ok: true,
    value: [{ ...report, kind: "post", reason: "failed_automated_check", detail: "Might show a weapon", summary: "Images, Knitting kit" }],
  });
  jest.mocked(getHeldPostPhotos).mockResolvedValue({ ok: true, value: ["https://signed/one"] });
  jest.mocked(reviewHeldPost).mockResolvedValue({ ok: true, value: null });
  await render(<ReportsScreen />);

  expect(await screen.findByText("Might show a weapon")).toBeOnTheScreen();
  expect(await screen.findByLabelText("Held photo 1")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Reason for the decision"), "Those are knitting needles");
  await fireEvent.press(screen.getByRole("button", { name: "Publish post" }));

  expect(reviewHeldPost).toHaveBeenCalledWith("report-id", true, "Those are knitting needles");
  expect(decideReport).not.toHaveBeenCalled();
});
