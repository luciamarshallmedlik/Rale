import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { CreatorPosts } from "@/components/creator-posts";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { ProfileWardrobe } from "@/components/profile-wardrobe";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { type FollowSummary, getFollowSummary, setFollowing } from "@/lib/follows";
import { isBlockedByMe, setBlocked } from "@/lib/messages";
import { getProfileByUsername, type Profile } from "@/lib/profiles";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; profile: Profile | null };

export default function ProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { profile: ownProfile } = useSession();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let current = true;
    getProfileByUsername(username).then((result) => {
      if (current) {
        setState(result.ok ? { status: "loaded", profile: result.value } : { status: "error", message: result.message });
      }
    });
    return () => {
      current = false;
    };
  }, [username, ownProfile]);

  if (state.status === "loading") {
    return <ActivityIndicator style={styles.centred} color={colors.ink} />;
  }
  if (state.status === "error") {
    return (
      <View style={styles.centred}>
        <FormError message={state.message} />
      </View>
    );
  }
  if (!state.profile) {
    return (
      <View style={styles.centred}>
        <Text style={styles.bio}>There&apos;s no one with the username @{username}.</Text>
      </View>
    );
  }

  const { profile } = state;
  const isOwn = ownProfile?.id === profile.id;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}>
      <BackButton />
      <View style={styles.header}>
        <Avatar path={profile.avatar_path} name={profile.display_name} size={64} />
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.name}>
            {profile.display_name}
          </Text>
          <View style={styles.tags}>
            <Text style={styles.username}>@{profile.username}</Text>
            {profile.style_tags.map((tag) => (
              <Text key={tag} style={styles.tag}>
                {tag}
              </Text>
            ))}
          </View>
          <FollowCounts profileId={profile.id} myId={ownProfile?.id} isOwn={isOwn} />
        </View>
      </View>
      {isOwn ? (
        <View style={styles.actions}>
          <Pill label="New post" onPress={() => router.push("/new-post")} />
          <Pill label="Edit profile" variant="outline" onPress={() => router.push("/edit-profile")} />
        </View>
      ) : null}
      <ProfileWardrobe ownerId={profile.id} bio={profile.bio} />
      <CreatorPosts authorId={profile.id} isOwn={isOwn} />
      {isOwn ? null : (
        <View style={styles.footer}>
          <BlockButton userId={profile.id} username={profile.username} />
          <TextButton
            label="Report"
            onPress={() => router.push({ pathname: "/report", params: { kind: "profile", id: profile.id, name: `@${profile.username}` } })}
          />
        </View>
      )}
    </ScrollView>
  );
}

function Pill({ label, onPress, variant = "solid", busy = false }: { label: string; onPress: () => void; variant?: "solid" | "outline"; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={[styles.pill, variant === "outline" ? styles.pillOutline : styles.pillSolid]}
    >
      <Text style={[styles.pillLabel, variant === "solid" && styles.pillLabelSolid]}>{label}</Text>
    </Pressable>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <Text style={styles.textButton}>{label}</Text>
    </Pressable>
  );
}

/** P4 and P9: follower counts, and a Follow button on other people's profiles. */
function FollowCounts({ profileId, myId, isOwn }: { profileId: string; myId: string | undefined; isOwn: boolean }) {
  const [summary, setSummary] = useState<FollowSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getFollowSummary(profileId, myId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setSummary(result.ok ? result.value : null);
      }
    });
    return () => {
      current = false;
    };
  }, [profileId, myId]);

  async function toggle() {
    if (!summary || !myId) {
      return;
    }
    const follow = !summary.followedByMe;
    setBusy(true);
    setError(null);
    const result = await setFollowing(myId, profileId, follow);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setSummary({ ...summary, followedByMe: follow, followers: summary.followers + (follow ? 1 : -1) });
  }

  if (!summary) {
    return <FormError message={error} />;
  }
  return (
    <View style={styles.follow}>
      <Text style={styles.counts}>
        {summary.followers} {summary.followers === 1 ? "follower" : "followers"} · {summary.following} following
      </Text>
      {isOwn || !myId ? null : (
        <Pill label={summary.followedByMe ? "Following" : "Follow"} variant={summary.followedByMe ? "outline" : "solid"} onPress={toggle} busy={busy} />
      )}
      <FormError message={error} />
    </View>
  );
}

/** A7: block or unblock someone from their profile. Blocking asks first and says what it does. */
function BlockButton({ userId, username }: { userId: string; username: string }) {
  const [blocked, setBlockedState] = useState<boolean | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    isBlockedByMe(userId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setBlockedState(result.ok ? result.value : null);
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  async function change(block: boolean) {
    setBusy(true);
    setError(null);
    const result = await setBlocked(userId, block);
    setBusy(false);
    setConfirming(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setBlockedState(block);
  }

  if (blocked === null) {
    return <FormError message={error} />;
  }
  return (
    <View style={styles.block}>
      {confirming ? (
        <>
          <Text style={styles.bio}>
            Block @{username}? They won&apos;t be able to see your profile or listings, message you or make offers. They aren&apos;t told.
          </Text>
          <Button label="Block" onPress={() => change(true)} busy={busy} />
          <Button label="Cancel" variant="secondary" onPress={() => setConfirming(false)} />
        </>
      ) : blocked ? (
        <TextButton label="Unblock" onPress={() => change(false)} />
      ) : (
        <TextButton label="Block" onPress={() => setConfirming(true)} />
      )}
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 24,
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  identity: {
    flex: 1,
    gap: 4,
  },
  name: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    color: colors.ink,
  },
  username: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 10,
  },
  tag: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  follow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  counts: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  pill: {
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pillSolid: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  pillOutline: {
    borderColor: colors.ink,
  },
  pillLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  pillLabelSolid: {
    color: colors.background,
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: 20,
  },
  textButton: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textDecorationLine: "underline",
  },
  block: {
    gap: 10,
  },
  bio: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  centred: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
});
