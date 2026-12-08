import { toIsoDate } from "@/lib/date-of-birth";

test("a real date becomes YYYY-MM-DD", () => {
  expect(toIsoDate("7", "3", "1995")).toBe("1995-03-07");
  expect(toIsoDate("29", "02", "2000")).toBe("2000-02-29");
});

test("dates that don't exist are rejected", () => {
  expect(toIsoDate("31", "02", "1995")).toBeNull();
  expect(toIsoDate("29", "02", "1999")).toBeNull();
  expect(toIsoDate("0", "1", "1995")).toBeNull();
  expect(toIsoDate("1", "13", "1995")).toBeNull();
});

test("incomplete or non-numeric input is rejected", () => {
  expect(toIsoDate("", "", "")).toBeNull();
  expect(toIsoDate("1", "1", "95")).toBeNull();
  expect(toIsoDate("a", "1", "1995")).toBeNull();
});
