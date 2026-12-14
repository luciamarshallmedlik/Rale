import { useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts } from "@/constants/theme";
import { getMutedKinds, MUTABLE_NOTIFICATIONS, type MutableKind, setMuted } from "@/lib/notifications";

/** N1: Settings → Notifications. Each social type, and occasion matches, can be switched off. */
export function NotificationSwitches() {
  const [muted, setMutedKinds] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getMutedKinds().then((result) => {
      if (current) {
        setMutedKinds(result.ok ? result.value : null);
        setError(result.ok ? null : result.message);
      }
    });
    return () => {
      current = false;
    };
  }, []);

  async function change(kind: MutableKind, on: boolean) {
    setError(null);
    const update = (mute: boolean) =>
      setMutedKinds((current) => {
        const next = new Set(current);
        if (mute) {
          next.add(kind);
        } else {
          next.delete(kind);
        }
        return next;
      });
    update(!on);
    const result = await setMuted(kind, !on);
    if (!result.ok) {
      update(on);
      setError(result.message);
    }
  }

  return (
    <View>
      {MUTABLE_NOTIFICATIONS.map(({ kind, label }) => (
        <View key={kind} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Switch
            accessibilityLabel={label}
            value={muted ? !muted.has(kind) : true}
            disabled={muted === null}
            onValueChange={(on) => change(kind, on)}
            trackColor={{ true: colors.ink }}
          />
        </View>
      ))}
      <Text style={styles.note}>Notifications about orders, payments and disputes always arrive.</Text>
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, gap: 12 },
  label: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, paddingHorizontal: 16, paddingVertical: 12 },
});
