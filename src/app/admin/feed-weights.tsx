import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { setFeedWeights } from "@/lib/admin";
import { getFeedWeights } from "@/lib/feed";
import type { FeedWeights } from "@/lib/for-you";

const FIELDS: { key: keyof FeedWeights; label: string; help: string }[] = [
  { key: "taste", label: "Taste", help: "Tags matching what someone liked, saved or bought" },
  { key: "following", label: "Following", help: "Posts and pieces from people they follow" },
  { key: "popularity", label: "Popularity", help: "Likes and saves this week" },
  { key: "recency", label: "Recency", help: "How new it is" },
  { key: "skip", label: "Quick skips", help: "Takes off for tags of posts they left within 3 seconds" },
  { key: "recencyHalfLifeHours", label: "Recency half life, in hours", help: "After this long, recency counts half as much" },
];

/** P7: the For you formula's weights. Changes apply the next time someone opens Inspiration. */
export default function FeedWeightsScreen() {
  const [values, setValues] = useState<Record<keyof FeedWeights, string> | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let current = true;
    getFeedWeights().then((result) => {
      if (!current) {
        return;
      }
      if (!result.ok) {
        return setError(result.message);
      }
      const weights = result.value;
      setValues({
        taste: String(weights.taste),
        following: String(weights.following),
        popularity: String(weights.popularity),
        recency: String(weights.recency),
        skip: String(weights.skip),
        recencyHalfLifeHours: String(weights.recencyHalfLifeHours),
      });
    });
    return () => {
      current = false;
    };
  }, []);

  async function save() {
    if (!values) {
      return;
    }
    if (FIELDS.some((field) => values[field.key].trim() === "" || !Number.isFinite(Number(values[field.key])))) {
      return setError("Every weight needs to be a number.");
    }
    if (!reason.trim()) {
      return setError("Write why you're changing the weights. It goes in the audit log.");
    }
    const [taste, following, popularity, recency, skip, recencyHalfLifeHours] = FIELDS.map((field) => Number(values[field.key]));
    setBusy(true);
    setSaved(false);
    const result = await setFeedWeights({ taste, following, popularity, recency, skip, recencyHalfLifeHours }, reason);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setError(null);
    setReason("");
    setSaved(true);
  }

  return (
    <AdminPage title="For you weights">
      <Text style={adminStyles.muted}>Higher numbers make that signal count for more. Use 0 to turn a signal off.</Text>
      {values ? (
        <View style={adminStyles.form}>
          {FIELDS.map((field) => (
            <View key={field.key}>
              <TextField
                label={field.label}
                value={values[field.key]}
                onChangeText={(text) => setValues({ ...values, [field.key]: text })}
                keyboardType="decimal-pad"
              />
              <Text style={adminStyles.muted}>{field.help}</Text>
            </View>
          ))}
          <TextField label="Reason for the change" value={reason} onChangeText={setReason} />
          <Button label="Save weights" onPress={save} busy={busy} />
          {saved ? <Text style={adminStyles.cell}>Saved. Inspiration uses these now.</Text> : null}
        </View>
      ) : null}
      <FormError message={error} />
    </AdminPage>
  );
}
