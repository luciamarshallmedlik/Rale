import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { getRemoved, type RemovedItem, restore } from "@/lib/admin";

/** T2: removed listings and suspended accounts. A Moderator restores them with a reason. */
export default function RemovedScreen() {
  const [items, setItems] = useState<RemovedItem[] | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getRemoved().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setItems(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  async function restoreItem(item: RemovedItem) {
    if (!reason.trim()) {
      return setError("Write the reason first. The owner sees it, and it goes in the audit log.");
    }
    const result = await restore(item, reason);
    if (!result.ok) {
      return setError(result.message);
    }
    setReason("");
    setVersion((previous) => previous + 1);
  }

  return (
    <AdminPage title="Removed and suspended">
      <View style={adminStyles.form}>
        <TextField label="Reason for restoring" value={reason} onChangeText={setReason} />
      </View>
      <FormError message={error} />
      {items?.length === 0 ? <Text style={adminStyles.muted}>Nothing is removed or suspended.</Text> : null}
      {items?.map((item) => (
        <View key={`${item.kind}${item.target_id}`} style={adminStyles.row}>
          <Text style={adminStyles.cell}>{item.kind === "listing" ? `Listing: ${item.summary}` : `Suspended: ${item.summary}`}</Text>
          <Text style={adminStyles.cell}>@{item.owner_username}</Text>
          <Button label="Restore" variant="secondary" onPress={() => restoreItem(item)} />
        </View>
      ))}
    </AdminPage>
  );
}
