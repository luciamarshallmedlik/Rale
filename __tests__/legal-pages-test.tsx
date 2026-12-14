import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import HelpScreen from "@/app/help";
import PrivacyScreen from "@/app/privacy";
import TermsScreen from "@/app/terms";
import { HELP } from "@/content/help";
import { PRIVACY } from "@/content/privacy";
import { TERMS } from "@/content/terms";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(), replace: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
});

test("the Terms explain the fee, delivery, returns and disputes, and link to the Privacy policy", async () => {
  await render(<TermsScreen />);

  expect(screen.getByRole("header", { name: "Terms" })).toBeOnTheScreen();
  for (const heading of ["Buyer protection fee", "Delivery", "Returns from business sellers", "Problems with an order"]) {
    expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole("link", { name: "Privacy policy" }));
  expect(router.push).toHaveBeenCalledWith("/privacy");
});

test("the Privacy policy says what RALE collects, who it shares it with and my rights, and links to the Terms", async () => {
  await render(<PrivacyScreen />);

  expect(screen.getByRole("header", { name: "Privacy policy" })).toBeOnTheScreen();
  for (const heading of ["What we collect", "Who we share it with", "How long we keep it", "Your rights"]) {
    expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole("link", { name: "Terms" }));
  expect(router.push).toHaveBeenCalledWith("/terms");
});

test("the Help centre answers questions about buying, selling and my account", async () => {
  await render(<HelpScreen />);

  expect(screen.getByRole("header", { name: "Help centre" })).toBeOnTheScreen();
  for (const heading of ["Buying", "Selling", "Your account"]) {
    expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
  }
  expect(screen.getByText("Something's wrong with my order. What do I do?")).toBeOnTheScreen();
});

test("Back on a legal page returns to the previous screen", async () => {
  jest.mocked(router.canGoBack).mockReturnValue(true);
  await render(<TermsScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Back" }));

  expect(router.back).toHaveBeenCalled();
});

test("no hyphens appear in the Terms, Privacy policy or Help centre", () => {
  const text = [
    ...[TERMS, PRIVACY].flatMap((document) => [
      document.title,
      document.intro,
      ...document.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
    ]),
    HELP.title,
    HELP.intro,
    ...HELP.topics.flatMap((topic) => [topic.heading, ...topic.questions.flatMap(({ question, answer }) => [question, answer])]),
  ];
  for (const line of text) {
    expect(line).not.toMatch(/[-‐‑–—]/);
  }
});
