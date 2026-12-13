import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { CreatorPosts } from "@/components/creator-posts";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PublicPieces } from "@/components/public-pieces";
import { PublishedRules } from "@/components/published-rules";
import { colors, fonts, radius } from "@/constants/theme";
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
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}>
      <View style={styles.back}>
        <BackButton />
      </View>
      <Avatar path={profile.avatar_path} name={profile.display_name} size={96} />
      <Text accessibilityRole="header" style={styles.name}>
        {profile.display_name}
      </Text>
      <Text style={styles.username}>@{profile.username}</Text>
      {profile.style_tags.length > 0 ? (
        <View style={styles.tags}>
          {profile.style_tags.map((tag) => (
            <Text key={tag} style={styles.tag}>
              {tag}
            </Text>
          ))}
        </View>
      ) : null}
      {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
      <FollowRow profileId={profile.id} myId={ownProfile?.id} isOwn={isOwn} />
      {isOwn ? (
        <>
          <Button label="New post" onPress={() => router.push("/new-post")} />
          <Button label="Edit profile" variant="secondary" onPress={() => router.push("/edit-profile")} />
        </>
      ) : (
        <>
          <BlockButton userId={profile.id} username={profile.username} />
          <Button
            label="Report"
            variant="secondary"
            onPress={() => router.push({ pathname: "/report", params: { kind: "profile", id: profile.id, name: `@${profile.username}` } })}
          />
        </>
      )}
      <PublishedRules ownerId={profile.id} />
      <PublicPieces ownerId={profile.id} />
      <CreatorPosts authorId={profile.id} isOwn={isOwn} />
    </ScrollView>
  );
}

/** P4 and P9: follower counts, and a Follow button on other people's profiles. */
function FollowRow({ profileId, myId, isOwn }: { profileId: string; myId: string | undefined; isOwn: boolean }) {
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
        <Button label={summary.followedByMe ? "Following" : "Follow"} variant={summary.followedByMe ? "secondary" : "primary"} onPress={toggle} busy={busy} />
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
        <Button label="Unblock" variant="secondary" onPress={() => change(false)} busy={busy} />
      ) : (
        <Button label="Block" variant="secondary" onPress={() => setConfirming(true)} />
      )}
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  follow: {
    alignItems: "center",
    gap: 10,
  },
  counts: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  block: {
    alignSelf: "stretch",
    gap: 10,
    marginTop: 12,
  },
  centred: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  content: {
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  back: {
    alignSelf: "stretch",
  },
  name: {
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    color: colors.ink,
  },
  username: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  tag: {
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  bio: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    textAlign: "center",
  },
});
