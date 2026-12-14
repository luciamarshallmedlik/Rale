import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { type AuditEntry, getAuditLog } from "@/lib/admin";

/** T2, Admins only: every admin action, newest first. Nobody can change it. */
export default function AuditLogScreen() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [before, setBefore] = useState<number | undefined>(undefined);

  useEffect(() => {
    let current = true;
    getAuditLog(before).then((result) => {
      if (!current) {
        return;
      }
      if (!result.ok) {
        return setError(result.message);
      }
      setError(null);
      setEntries((previous) => (before === undefined ? result.value : [...previous, ...result.value]));
      setHasMore(result.value.length === 100);
    });
    return () => {
      current = false;
    };
  }, [before]);

  return (
    <AdminPage title="Audit log">
      <FormError message={error} />
      {entries.length === 0 && !error ? <Text style={adminStyles.muted}>Nothing has been done yet.</Text> : null}
      {entries.map((entry) => (
        <View key={entry.id} style={adminStyles.row}>
          <Text style={adminStyles.muted}>{new Date(entry.created_at).toLocaleString("en-GB", { timeZone: "Europe/London" })}</Text>
          <Text style={adminStyles.cell}>@{entry.actor}</Text>
          <Text style={adminStyles.cell}>
            {entry.action.replaceAll("_", " ")} ({entry.target_kind} {entry.target_id.slice(0, 8)})
          </Text>
          <Text style={adminStyles.cell}>{entry.reason}</Text>
        </View>
      ))}
      {hasMore ? <Button label="Older" variant="secondary" onPress={() => setBefore(entries[entries.length - 1]?.id)} /> : null}
    </AdminPage>
  );
}
