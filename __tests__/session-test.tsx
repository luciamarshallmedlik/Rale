import AsyncStorage from "@react-native-async-storage/async-storage";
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
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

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
  const { loadError } = useSession();
  const screenName = loadError ? "error" : isLoading ? "nothing yet" : !session ? "sign in" : profile ? "home" : "finish your profile";
  shown.push(screenName);
  return <Text>{screenName}</Text>;
}

beforeEach(async () => {
  shown.length = 0;
  await AsyncStorage.clear();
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

async function openApp(userId: string | null) {
  await render(
    <SessionProvider>
      <WhatTheAppShows />
    </SessionProvider>,
  );
  await act(async () => {
    mockAuthCallback("INITIAL_SESSION", userId ? { user: { id: userId } } : null);
    jest.runAllTimers();
  });
}

test("opening the app again goes home straight away with the profile from last time, then refreshes it", async () => {
  await AsyncStorage.setItem("rale.profile", JSON.stringify({ userId: "maya-id", profile: maya }));
  let resolveProfile: (value: { ok: true; value: Profile }) => void = () => {};
  jest.mocked(getProfileById).mockReturnValue(new Promise((resolve) => (resolveProfile = resolve)));

  await openApp("maya-id");
  expect(screen.getByText("home")).toBeOnTheScreen();

  await act(async () => {
    resolveProfile({ ok: true, value: { ...maya, display_name: "Maya O" } });
  });
  expect(JSON.parse((await AsyncStorage.getItem("rale.profile")) ?? "{}").profile.display_name).toBe("Maya O");
});

test("a profile remembered for someone else isn't used", async () => {
  await AsyncStorage.setItem("rale.profile", JSON.stringify({ userId: "someone-else", profile: maya }));
  jest.mocked(getProfileById).mockReturnValue(new Promise(() => undefined));

  await openApp("maya-id");

  expect(screen.getByText("nothing yet")).toBeOnTheScreen();
});

test("signing out forgets the remembered profile", async () => {
  await AsyncStorage.setItem("rale.profile", JSON.stringify({ userId: "maya-id", profile: maya }));

  await openApp(null);

  expect(screen.getByText("sign in")).toBeOnTheScreen();
  expect(await AsyncStorage.getItem("rale.profile")).toBeNull();
});

test("if refreshing the remembered profile fails, the app stays open rather than showing an error", async () => {
  await AsyncStorage.setItem("rale.profile", JSON.stringify({ userId: "maya-id", profile: maya }));
  jest.mocked(getProfileById).mockResolvedValue({ ok: false, message: "offline" });

  await openApp("maya-id");

  expect(screen.getByText("home")).toBeOnTheScreen();
});
