import { fireEvent, render, screen } from "@testing-library/react-native";

import MyDataScreen from "@/app/(app)/my-data";
import { downloadMyData } from "@/lib/my-data";

jest.mock("@/lib/my-data", () => ({ downloadMyData: jest.fn() }));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
});

test("I download a copy of my data", async () => {
  jest.mocked(downloadMyData).mockResolvedValue({ ok: true, value: null });
  await render(<MyDataScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Download my data" }));

  expect(downloadMyData).toHaveBeenCalled();
  expect(await screen.findByText("Your file is ready.")).toBeOnTheScreen();
});

test("if the file can't be made, I'm told", async () => {
  jest.mocked(downloadMyData).mockResolvedValue({ ok: false, message: "We couldn't make your file. Check your connection and try again." });
  await render(<MyDataScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Download my data" }));

  expect(await screen.findByText("We couldn't make your file. Check your connection and try again.")).toBeOnTheScreen();
});
