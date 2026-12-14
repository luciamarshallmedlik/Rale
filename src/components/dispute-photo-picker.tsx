import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { uploadDisputePhoto } from "@/lib/disputes";

type Props = { userId: string; orderId: string; paths: string[]; onChange: (paths: string[]) => void };
type Uploaded = { path: string; uri: string };

/** Adds up to 6 photos to a dispute, uploading each as it's chosen. */
export function DisputePhotoPicker({ userId, orderId, paths, onChange }: Props) {
  const [uploaded, setUploaded] = useState<Uploaded[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addPhoto() {
    setError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
    if (picked.canceled) {
      return;
    }
    setBusy(true);
    const uri = picked.assets[0].uri;
    const result = await uploadDisputePhoto(userId, orderId, uri);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setUploaded((now) => [...now, { path: result.value, uri }]);
    onChange([...paths, result.value]);
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Photos ({paths.length} of 6)</Text>
      {uploaded.length > 0 ? (
        <View style={styles.row}>
          {uploaded.map((photo) => (
            <Image key={photo.path} source={photo.uri} style={styles.thumb} contentFit="cover" accessibilityLabel="Added photo" />
          ))}
        </View>
      ) : null}
      {paths.length < 6 ? <Button label="Add a photo" variant="secondary" onPress={addPhoto} busy={busy} /> : null}
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  thumb: {
    width: 64,
    height: 80,
    borderRadius: radius.small,
    backgroundColor: colors.placeholder,
  },
});
