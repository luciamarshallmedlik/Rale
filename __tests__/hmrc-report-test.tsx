import { hmrcReportCsv, type HmrcReportRow } from "@/lib/admin";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const row: HmrcReportRow = {
  seller_id: "seller-id",
  username: "hattie",
  display_name: "Hattie, Vintage",
  legal_first_name: "Harriet",
  legal_last_name: "Jones",
  date_of_birth: "1990-04-02",
  tax_id_kind: "nino",
  tax_id: "AB123456C",
  address: "=1 Flower Street",
  town: "London",
  postcode: "E2 7DJ",
  stripe_account_id: "acct_123",
  sales: 31,
  sales_pence: 182050,
  q1_pence: 0,
  q2_pence: 50000,
  q3_pence: 32050,
  q4_pence: 100000,
};

test("the HMRC report has a heading row and one row per seller, in pounds", () => {
  const [headings, first] = hmrcReportCsv([row]).split("\n");

  expect(headings).toBe(
    "Username,Legal first name,Legal last name,Profile name,Date of birth,Tax ID type,Tax ID,Address,Town,Postcode,Stripe account,Sales,Sales total £,Jan to Mar £,Apr to Jun £,Jul to Sep £,Oct to Dec £",
  );
  expect(first).toBe(
    `hattie,Harriet,Jones,"Hattie, Vintage",1990-04-02,National Insurance number,AB123456C,'=1 Flower Street,London,E2 7DJ,acct_123,31,1820.50,0.00,500.00,320.50,1000.00`,
  );
});

test("a seller who hasn't given tax details yet still appears, with those cells empty", () => {
  const [, first] = hmrcReportCsv([{ ...row, tax_id_kind: "", tax_id: "", address: "", town: "", postcode: "" }]).split("\n");

  expect(first).toContain("1990-04-02,,,,,,acct_123");
});
