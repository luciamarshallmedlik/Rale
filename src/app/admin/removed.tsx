import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { banAccount, getRemoved, type RemovedItem, restore, useTeamRole } from "@/lib/admin";

/** T2: removed listings and suspended accounts. A Moderator restores them with a reason. */
export default function RemovedScreen() {
  const role = useTeamRole();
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

  async function act(item: RemovedItem, action: "restore" | "ban") {
    if (!reason.trim()) {
      return setError("Write the reason first. It goes in the audit log.");
    }
    const result = action === "ban" ? await banAccount(item.target_id, reason) : await restore(item, reason);
    if (!result.ok) {
      return setError(result.message);
    }
    setReason("");
    setVersion((previous) => previous + 1);
  }

  return (
    <AdminPage title="Removed and suspended">
      <View style={adminStyles.form}>
        <TextField label="Reason" value={reason} onChangeText={setReason} />
      </View>
      <FormError message={error} />
      {items?.length === 0 ? <Text style={adminStyles.muted}>Nothing is removed or suspended.</Text> : null}
      {items?.map((item) => (
        <View key={`${item.kind}${item.target_id}`} style={adminStyles.row}>
          <Text style={adminStyles.cell}>
            {item.kind === "listing" ? `Listing: ${item.summary}` : `${item.banned ? "Banned" : "Suspended"}: ${item.summary}`}
          </Text>
          <Text style={adminStyles.cell}>@{item.owner_username}</Text>
          {item.banned ? null : <Button label="Restore" variant="secondary" onPress={() => act(item, "restore")} />}
          {item.kind === "profile" && !item.banned && role === "admin" ? (
            <Button label={`Ban @${item.owner_username} for good`} onPress={() => act(item, "ban")} />
          ) : null}
        </View>
      ))}
    </AdminPage>
  );
}
