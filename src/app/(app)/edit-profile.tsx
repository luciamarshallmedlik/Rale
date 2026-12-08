import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FormScreen } from "@/components/form-screen";
import { TextField } from "@/components/text-field";
import { parseStyleTags, replaceAvatar, updateProfile } from "@/lib/profiles";
import { useSession } from "@/lib/session";

export default function EditProfile() {
  const { profile, refreshProfile } = useSession();
  const [username, setUsername] = useState(profile?.username ?? "");
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [styleTags, setStyleTags] = useState(profile?.style_tags.join(", ") ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) {
    return null;
  }
  const current = profile;

  async function changePhoto() {
    setError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (picked.canceled) {
      return;
    }
    setUploading(true);
    const result = await replaceAvatar(current, picked.assets[0].uri);
    setUploading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    await refreshProfile();
  }

  async function save() {
    setError(null);
    setSaving(true);
    const result = await updateProfile(current.id, {
      username,
      display_name: displayName,
      bio,
      style_tags: parseStyleTags(styleTags),
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    await refreshProfile();
    router.replace(`/profile/${username.trim().toLowerCase()}`);
  }

  return (
    <FormScreen title="Edit profile">
      <View style={styles.photo}>
        <Avatar path={current.avatar_path} name={current.display_name} size={96} />
        <Button label="Change photo" variant="secondary" onPress={changePhoto} busy={uploading} />
      </View>
      <TextField label="Display name" value={displayName} onChangeText={setDisplayName} />
      <TextField label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
      <TextField label="Bio" value={bio} onChangeText={setBio} multiline maxLength={300} />
      <TextField
        label="Style tags (up to 3, separated by commas)"
        value={styleTags}
        onChangeText={setStyleTags}
        placeholder="Knitwear, Print clash"
      />
      <FormError message={error} />
      <Button label="Save" onPress={save} busy={saving} disabled={uploading} />
      <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  photo: {
    alignItems: "center",
    gap: 12,
  },
});
