import { fireEvent, render, screen } from "@testing-library/react-native";

import BrandVerificationScreen from "@/app/(app)/brand-verification";
import BrandVerificationQueueScreen from "@/app/admin/brand-verification";
import { decideBrandVerification, getBrandVerificationQueue } from "@/lib/admin";
import { getMyBrandVerification, requestBrandVerification } from "@/lib/brand-verification";

const mockProfile = { is_verified_brand: false };

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ profile: mockProfile }) }));
jest.mock("@/lib/brand-verification", () => ({ getMyBrandVerification: jest.fn(), requestBrandVerification: jest.fn() }));
jest.mock("@/lib/admin", () => ({
  ...jest.requireActual("@/lib/admin"),
  getBrandVerificationQueue: jest.fn(),
  decideBrandVerification: jest.fn(),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.is_verified_brand = false;
});

test("a brand asks to be verified and is told it's being checked", async () => {
  jest.mocked(getMyBrandVerification)
    .mockResolvedValueOnce({ ok: true, value: null })
    .mockResolvedValue({
      ok: true,
      value: { id: "r1", company_name: "Maya Studio Ltd", status: "pending", decision_reason: null, created_at: "2026-12-11T10:00:00Z" },
    });
  jest.mocked(requestBrandVerification).mockResolvedValue({ ok: true, value: null });
  await render(<BrandVerificationScreen />);

  await fireEvent.changeText(await screen.findByLabelText("Company name"), "Maya Studio Ltd");
  await fireEvent.changeText(screen.getByLabelText("Companies House number"), "SC123456");
  await fireEvent.changeText(screen.getByLabelText("Contact email on your brand's website domain"), "hello@maya.studio");
  await fireEvent.press(screen.getByRole("button", { name: "Ask to be verified" }));

  expect(requestBrandVerification).toHaveBeenCalledWith("Maya Studio Ltd", "SC123456", "hello@maya.studio");
  expect(await screen.findByText(/We're checking the details for Maya Studio Ltd/)).toBeOnTheScreen();
});

test("a rejected brand sees why and can ask again", async () => {
  jest.mocked(getMyBrandVerification).mockResolvedValue({
    ok: true,
    value: { id: "r1", company_name: "Maya Studio Ltd", status: "rejected", decision_reason: "Company is dissolved", created_at: "2026-12-11T10:00:00Z" },
  });
  await render(<BrandVerificationScreen />);

  expect(await screen.findByText(/Reason: Company is dissolved/)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Ask to be verified" })).toBeOnTheScreen();
});

test("a verified brand is told what it gets", async () => {
  mockProfile.is_verified_brand = true;
  jest.mocked(getMyBrandVerification).mockResolvedValue({ ok: true, value: null });
  await render(<BrandVerificationScreen />);

  expect(await screen.findByText(/Your account is a verified brand./)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Ask to be verified" })).toBeNull();
});

test("a moderator approves a request with a reason", async () => {
  jest.mocked(getBrandVerificationQueue).mockResolvedValue({
    ok: true,
    value: [
      {
        request_id: "r1",
        username: "maya",
        display_name: "Maya",
        company_name: "Maya Studio Ltd",
        company_number: "SC123456",
        contact_email: "hello@maya.studio",
        created_at: "2026-12-11T10:00:00Z",
      },
    ],
  });
  jest.mocked(decideBrandVerification).mockResolvedValue({ ok: true, value: null });
  await render(<BrandVerificationQueueScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Approve" }));
  expect(screen.getByText(/Write the reason first./)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Reason the brand will see"), "Active on Companies House");
  await fireEvent.press(screen.getByRole("button", { name: "Approve" }));

  expect(decideBrandVerification).toHaveBeenCalledWith("r1", true, "Active on Companies House");
});
