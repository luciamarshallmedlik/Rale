import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { getProfileById, type Profile } from "@/lib/profiles";
import { SessionProvider, useSession } from "@/lib/session";

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;
let mockAuthCallback: AuthCallback = () => {};

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (callback: AuthCallback) => {
        mockAuthCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    },
  },
}));
jest.mock("@/lib/profiles", () => ({ getProfileById: jest.fn() }));

const maya: Profile = {
  id: "maya-id",
  username: "maya",
  display_name: "Maya Okafor",
  bio: "",
  style_tags: [],
  avatar_path: null,
  seller_kind: null,
  is_verified_brand: false,
};

/** What the app's root decides to show, written down every time it renders. */
const shown: string[] = [];
function WhatTheAppShows() {
  const { session, profile, isLoading } = useSession();
  const screenName = isLoading ? "nothing yet" : !session ? "sign in" : profile ? "home" : "finish your profile";
  shown.push(screenName);
  return <Text>{screenName}</Text>;
}

beforeEach(() => {
  shown.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

test("logging in to an account that already has a profile goes straight home, never via finish your profile", async () => {
  let resolveProfile: (value: { ok: true; value: Profile }) => void = () => {};
  jest.mocked(getProfileById).mockReturnValue(new Promise((resolve) => (resolveProfile = resolve)));
  await render(
    <SessionProvider>
      <WhatTheAppShows />
    </SessionProvider>,
  );
  await act(async () => {
    mockAuthCallback("INITIAL_SESSION", null);
    jest.runAllTimers();
  });
  expect(screen.getByText("sign in")).toBeOnTheScreen();

  await act(async () => {
    mockAuthCallback("SIGNED_IN", { user: { id: "maya-id" } });
    jest.runAllTimers();
  });
  await act(async () => {
    resolveProfile({ ok: true, value: maya });
  });

  expect(screen.getByText("home")).toBeOnTheScreen();
  expect(shown).not.toContain("finish your profile");
});

test("a new account without a profile is sent to finish it", async () => {
  jest.mocked(getProfileById).mockResolvedValue({ ok: true, value: null });
  await render(
    <SessionProvider>
      <WhatTheAppShows />
    </SessionProvider>,
  );
  await act(async () => {
    mockAuthCallback("SIGNED_IN", { user: { id: "new-id" } });
    jest.runAllTimers();
  });

  expect(await screen.findByText("finish your profile")).toBeOnTheScreen();
});
