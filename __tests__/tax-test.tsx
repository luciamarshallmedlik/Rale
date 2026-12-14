import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import TaxDetailsScreen from "@/app/(app)/tax-details";
import { TaxCard } from "@/components/tax-card";
import { getTaxStatus, submitTaxDetails, type TaxStatus } from "@/lib/tax";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/tax", () => ({ ...jest.requireActual("@/lib/tax"), getTaxStatus: jest.fn(), submitTaxDetails: jest.fn() }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { back: jest.fn(), canGoBack: jest.fn(), push: jest.fn(), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

const reached: TaxStatus = { sales: 31, sales_pence: 90000, reached: true, details_given: false, payouts_held: false };

beforeEach(() => {
  jest.clearAllMocks();
});

test("a seller over HMRC's threshold is asked for their tax details", async () => {
  jest.mocked(getTaxStatus).mockResolvedValue({ ok: true, value: reached });
  await render(<TaxCard />);

  expect(await screen.findByText(/You've made 31 sales this year, so RALE has to report them to HMRC./)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link"));
  expect(router.push).toHaveBeenCalledWith("/tax-details");
});

test("a seller whose payouts are held is told why", async () => {
  jest.mocked(getTaxStatus).mockResolvedValue({ ok: true, value: { ...reached, payouts_held: true } });
  await render(<TaxCard />);

  expect(await screen.findByText("Your payouts are on hold")).toBeOnTheScreen();
  expect(screen.getByText(/Add your tax details to get paid again./)).toBeOnTheScreen();
});

test("nothing shows under the threshold, or once details are given", async () => {
  jest.mocked(getTaxStatus).mockResolvedValue({ ok: true, value: { ...reached, reached: false } });
  await render(<TaxCard />);
  jest.mocked(getTaxStatus).mockResolvedValue({ ok: true, value: { ...reached, details_given: true } });
  await render(<TaxCard />);

  expect(screen.queryByText(/report them to HMRC/)).toBeNull();
});

test("the seller gives their legal name, a UTR and their address", async () => {
  jest.mocked(submitTaxDetails).mockResolvedValue({ ok: true, value: null });
  await render(<TaxDetailsScreen />);

  await fireEvent.changeText(screen.getByLabelText("Legal first name"), "Maya");
  await fireEvent.changeText(screen.getByLabelText("Legal last name"), "Okafor");
  await fireEvent.press(screen.getByRole("radio", { name: "Unique Taxpayer Reference (UTR)" }));
  await fireEvent.changeText(screen.getByLabelText("UTR"), "1234567890");
  await fireEvent.changeText(screen.getByLabelText("Home address"), "12 Mare Street");
  await fireEvent.changeText(screen.getByLabelText("Town"), "London");
  await fireEvent.changeText(screen.getByLabelText("Postcode"), "e83pn");
  await fireEvent.press(screen.getByRole("button", { name: "Save tax details" }));

  expect(submitTaxDetails).toHaveBeenCalledWith({
    firstName: "Maya",
    lastName: "Okafor",
    kind: "utr",
    taxId: "1234567890", address: "12 Mare Street", town: "London", postcode: "e83pn" });
  expect(router.replace).toHaveBeenCalledWith("/sell");
});

test("a number that isn't right is explained", async () => {
  jest.mocked(submitTaxDetails).mockResolvedValue({ ok: false, message: "A UTR is 10 numbers." });
  await render(<TaxDetailsScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Save tax details" }));

  expect(await screen.findByText("A UTR is 10 numbers.")).toBeOnTheScreen();
  expect(router.replace).not.toHaveBeenCalled();
});
