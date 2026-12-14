import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { getTeam, removeTeamMember, setTeamMember, type TeamMember, type TeamRole, useTeamRole } from "@/lib/admin";

const ROLE_LABELS: Record<TeamRole, string> = { moderator: "Moderator", admin: "Admin" };

/** T2: who is on the team. Admins add people, change their role and remove them, always with a reason. */
export default function TeamScreen() {
  const myRole = useTeamRole();
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<TeamRole>("moderator");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((previous) => previous + 1), []);

  useEffect(() => {
    let current = true;
    getTeam().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setTeam(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  async function add() {
    setBusy(true);
    const result = await setTeamMember(username, role, reason);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setUsername("");
    setReason("");
    load();
  }

  async function remove(member: TeamMember) {
    if (!reason.trim()) {
      return setError(`Write why @${member.username} is leaving the team in the reason box first.`);
    }
    const result = await removeTeamMember(member.user_id, reason);
    if (!result.ok) {
      return setError(result.message);
    }
    setReason("");
    load();
  }

  return (
    <AdminPage title="Team">
      <FormError message={error} />
      {team.map((member) => (
        <View key={member.user_id} style={adminStyles.row}>
          <Text style={adminStyles.cell}>
            {member.display_name} <Text style={adminStyles.muted}>@{member.username}</Text>
          </Text>
          <Text style={adminStyles.cell}>{ROLE_LABELS[member.role]}</Text>
          {myRole === "admin" ? <Button label="Remove" variant="secondary" onPress={() => remove(member)} /> : null}
        </View>
      ))}
      {myRole === "admin" ? (
        <View style={adminStyles.form}>
          <Text style={adminStyles.heading}>Add someone or change their role</Text>
          <TextField label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" />
          <View style={adminStyles.choices}>
            {(["moderator", "admin"] as const).map((option) => (
              <Chip key={option} label={ROLE_LABELS[option]} selected={role === option} onPress={() => setRole(option)} />
            ))}
          </View>
          <TextField label="Reason" value={reason} onChangeText={setReason} />
          <Button label="Save" onPress={add} busy={busy} disabled={!username.trim() || !reason.trim()} />
        </View>
      ) : null}
    </AdminPage>
  );
}
