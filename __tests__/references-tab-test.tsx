import { fireEvent, render, screen } from "@testing-library/react-native";

import { ReferencesTab } from "@/components/references-tab";
import type { Reference } from "@/lib/references";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const reference = (id: string, caption: string, likesColour: boolean): Reference => ({
  post: {
    id,
    kind: "images",
    title: null,
    caption,
    body: null,
    style_tags: [],
    published_at: "2026-12-12T10:00:00Z",
    author: null,
    post_media: [],
    post_videos: null,
  },
  answers: { likesColour, colours: [], likesTexture: false, textures: [], likesShape: false, shapes: [] },
});

test("I like this shows only the References I said what I like about", async () => {
  await render(<ReferencesTab references={[reference("a", "Red and cream", true), reference("b", "Just saved", false)]} />);
  expect(screen.getByText("Just saved")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "I like this" }));

  expect(screen.getByText("Red and cream")).toBeOnTheScreen();
  expect(screen.queryByText("Just saved")).toBeNull();
  expect(screen.getByRole("button", { name: "I like this", selected: true })).toBeOnTheScreen();
});
