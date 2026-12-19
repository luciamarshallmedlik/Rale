import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { CreatorListings } from "@/components/creator-listings";
import { CreatorPosts } from "@/components/creator-posts";
import { FormError } from "@/components/form-error";
import { OutfitCards } from "@/components/outfit-cards";
import { PageHeader } from "@/components/page-header";
import { PillTab } from "@/components/pill-tab";
import { BackToRules, RulesTab } from "@/components/rules-tab";
import { WardrobePieces } from "@/components/wardrobe-pieces";
import { colors, fonts, radius, WIDE_SCREEN, widePage } from "@/constants/theme";
import { type FollowSummary, getFollowSummary, setFollowing } from "@/lib/follows";
import { isBlockedByMe, setBlocked } from "@/lib/messages";
import { getOutfits, type Outfit } from "@/lib/outfits";
import { getProfileByUsername, type Profile } from "@/lib/profiles";
import type { RuleGroup } from "@/lib/rules";
import { useSession } from "@/lib/session";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

// The Wardrobe's tabs, seen by someone else. Outfits shows only the ones they've shared.
const TABS = ["Posts", "Rale", "Pieces", "Outfits", "For Sale"] as const;
type Tab = (typeof TABS)[number];

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; profile: Profile | null };

export default function ProfileScreen() {
  // Links from elsewhere in the app carry the person's id too, so their page can load in one wait rather than two.
  const { username, id: linkedId } = useLocalSearchParams<{ username: string; id?: string }>();
  const { profile: ownProfile } = useSession();
  const [state, setState] = useState<LoadState>({ status: "loading" });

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

  if (state.status === "error") {
    return (
      <View style={styles.centred}>
        <FormError message={state.message} />
      </View>
    );
  }
  if (state.status === "loaded" && !state.profile) {
    return (
      <View style={styles.centred}>
        <Text style={styles.bio}>There&apos;s no one with the username @{username}.</Text>
      </View>
    );
  }
  // The username decides whose page it is: if the linked id turns out to be someone else's, the page starts again with theirs.
  const profile = state.status === "loaded" ? state.profile : null;
  const profileId = profile?.id ?? linkedId;
  if (!profileId) {
    return <ActivityIndicator style={styles.centred} color={colors.ink} />;
  }
  return <CreatorWardrobe key={profileId} profileId={profileId} username={username} profile={profile} isOwn={ownProfile?.id === profileId} myId={ownProfile?.id} />;
}

type Shared = { pieces: WardrobePiece[]; outfits: Outfit[] };

/** P9 and W3: a creator's page, laid out like my Wardrobe, showing only what they've made public. */
type CreatorProps = { profileId: string; username: string; profile: Profile | null; isOwn: boolean; myId: string | undefined };

function CreatorWardrobe({ profileId, username, profile, isOwn, myId }: CreatorProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [tab, setTab] = useState<Tab>("Posts");
  const [openGroup, setOpenGroup] = useState<RuleGroup | null>(null);
  const [shared, setShared] = useState<Shared | null>(null);
  const [error, setError] = useState<string | null>(null);
  const follow = useFollowSummary(profileId, myId);

  useEffect(() => {
    let current = true;
    Promise.all([getWardrobePieces(profileId), getOutfits(profileId)]).then(([pieces, outfits]) => {
      if (!current) {
        return;
      }
      if (!pieces.ok) {
        setError(pieces.message);
        return;
      }
      if (!outfits.ok) {
        setError(outfits.message);
        return;
      }
      setShared({
        pieces: pieces.value.filter((piece) => piece.isPublic && !piece.archived),
        outfits: outfits.value.filter((outfit) => outfit.isPublic),
      });
    });
    return () => {
      current = false;
    };
  }, [profileId]);

  function chooseTab(name: Tab) {
    setTab(name);
    setOpenGroup(null);
  }

  const firstName = profile?.display_name.split(" ")[0];
  const photos = shared?.pieces.flatMap((piece) => (piece.status === "saved" && piece.frontPhotoUrl ? [piece.frontPhotoUrl] : [])) ?? [];
  return (
    <ScrollView style={styles.screen}>
      <PageHeader showBack />
      <View style={[styles.content, isWide && styles.contentWide]}>
        {profile ? (
          <View style={styles.titleBlock}>
            <View style={styles.titleActions}>
              {isOwn ? (
                <Pill label="Edit profile" variant="outline" onPress={() => router.push("/edit-profile")} />
              ) : (
                <FollowButton profileId={profileId} myId={myId} follow={follow} />
              )}
            </View>
            <Text accessibilityRole="header" accessibilityLabel={profile.display_name} style={[styles.title, isWide && styles.titleWide]}>
              {`${firstName}’s `}
              <Text style={[styles.titleItalic, isWide && styles.titleItalicWide]}>wardrobe</Text>
            </Text>
            <View style={styles.identity}>
              <Avatar path={profile.avatar_path} name={profile.display_name} size={36} />
              <View style={styles.identityText}>
                <Text style={styles.username}>@{profile.username}</Text>
                <FollowCounts follow={follow} />
              </View>
            </View>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
          </View>
        ) : (
          <ActivityIndicator color={colors.ink} />
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={!isWide && styles.tabRowPhone}
          contentContainerStyle={[styles.tabs, !isWide && styles.tabsPhone]}
        >
          {tab === "Rale" && openGroup ? <BackToRules onPress={() => setOpenGroup(null)} /> : null}
          {TABS.map((name) => (
            <PillTab key={name} label={name} selected={tab === name} onPress={() => chooseTab(name)} />
          ))}
        </ScrollView>
        <FormError message={error} />
        {tab === "Posts" ? <CreatorPosts authorId={profileId} /> : null}
        {shared === null && !error && tab !== "Posts" ? <ActivityIndicator color={colors.ink} /> : null}
        {shared ? (
          <>
            {tab === "Rale" ? (
              <RulesTab userId={profileId} open={openGroup} onOpen={setOpenGroup} photos={photos} readOnly={{ styleTags: profile?.style_tags ?? [] }} />
            ) : null}
            {tab === "Pieces" ? <WardrobePieces userId={profileId} pieces={shared.pieces} onSaved={() => undefined} readOnly /> : null}
            {tab === "For Sale" ? <CreatorListings sellerId={profileId} /> : null}
            {tab === "Outfits" ? (
              shared.outfits.length > 0 ? <OutfitCards outfits={shared.outfits} /> : <Text style={styles.empty}>No shared outfits yet</Text>
            ) : null}
          </>
        ) : null}
        {isOwn ? null : (
          <View style={styles.footer}>
            <BlockButton userId={profileId} username={username} />
            <TextButton
              label="Report"
              onPress={() => router.push({ pathname: "/report", params: { kind: "profile", id: profileId, name: `@${username}` } })}
            />
          </View>
        )}
      </View>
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

/** P4: follower counts, loaded once for the counts and the Follow button. */
function useFollowSummary(profileId: string, myId: string | undefined) {
  const [summary, setSummary] = useState<FollowSummary | null>(null);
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

  return { summary, setSummary, error, setError };
}

type Follow = ReturnType<typeof useFollowSummary>;

function FollowCounts({ follow: { summary, error } }: { follow: Follow }) {
  if (!summary) {
    return <FormError message={error} />;
  }
  return (
    <Text style={styles.counts}>
      {summary.followers} {summary.followers === 1 ? "follower" : "followers"} · {summary.following} following
    </Text>
  );
}

/** P9: Follow sits where Purchases sits on my Wardrobe. */
function FollowButton({ profileId, myId, follow }: { profileId: string; myId: string | undefined; follow: Follow }) {
  const { summary, setSummary, error, setError } = follow;
  const [busy, setBusy] = useState(false);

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

  if (!summary || !myId) {
    return <FormError message={error} />;
  }
  return (
    <>
      <Pill label={summary.followedByMe ? "Following" : "Follow"} variant={summary.followedByMe ? "outline" : "solid"} onPress={toggle} busy={busy} />
      <FormError message={error} />
    </>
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
  screen: { flex: 1, backgroundColor: colors.background },
  // The same spacing, title and tab row as my Wardrobe.
  content: { gap: 20, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96 },
  contentWide: { ...widePage, paddingTop: 32 },
  titleBlock: { gap: 8 },
  titleActions: { flexDirection: "row", alignSelf: "flex-end", alignItems: "center", gap: 8 },
  title: { fontFamily: fonts.body, fontSize: 28, lineHeight: 36, textTransform: "uppercase", color: colors.ink },
  titleWide: { fontSize: 44, lineHeight: 50 },
  titleItalic: { fontFamily: fonts.serifItalic, fontSize: 34, textTransform: "none" },
  titleItalicWide: { fontSize: 53 },
  identity: { flexDirection: "row", alignItems: "center", gap: 10 },
  identityText: { gap: 2 },
  username: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  counts: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  tabs: { gap: 6 },
  tabRowPhone: { marginHorizontal: -16 },
  tabsPhone: { paddingHorizontal: 16 },
  pill: { minHeight: 38, justifyContent: "center", paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1 },
  pillSolid: { borderColor: colors.ink, backgroundColor: colors.ink },
  pillOutline: { borderColor: colors.ink },
  pillLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  pillLabelSolid: { color: colors.background },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 20, marginTop: 12 },
  textButton: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: "underline" },
  block: { gap: 10 },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  bio: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  centred: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: colors.background },
});
