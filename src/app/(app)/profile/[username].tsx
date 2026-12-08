import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { colors } from "@/constants/colors";
import { getProfileByUsername, type Profile } from "@/lib/profiles";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; profile: Profile | null };

export default function ProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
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
    <ScrollView contentContainerStyle={styles.content}>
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
      {isOwn ? <Button label="Edit profile" variant="secondary" onPress={() => router.push("/edit-profile")} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
    padding: 24,
    paddingTop: 64,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  name: {
    fontSize: 24,
    color: colors.ink,
    textTransform: "uppercase",
  },
  username: {
    fontSize: 15,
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
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 13,
    color: colors.ink,
  },
  bio: {
    fontSize: 16,
    color: colors.ink,
    textAlign: "center",
  },
});
