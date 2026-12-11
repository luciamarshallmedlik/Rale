import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { decideReport, getModerationQueue, type QueuedReport, type ReportDecision } from "@/lib/admin";

const KIND_LABELS: Record<string, string> = { listing: "Listing", message: "Message", profile: "Account" };

/** T1 and T2: the moderation queue. Every decision needs a reason, which the owner sees and the audit log keeps. */
export default function ReportsScreen() {
  const [reports, setReports] = useState<QueuedReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getModerationQueue().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setReports(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  return (
    <AdminPage title="Reports">
      <FormError message={error} />
      {reports?.length === 0 ? <Text style={adminStyles.muted}>Nothing to look at. The queue is empty.</Text> : null}
      {reports?.map((report) => (
        <ReportCard key={report.report_id} report={report} onDecided={() => setVersion((previous) => previous + 1)} />
      ))}
    </AdminPage>
  );
}

function ReportCard({ report, onDecided }: { report: QueuedReport; onDecided: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<ReportDecision | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: ReportDecision) {
    if (!reason.trim()) {
      return setError("Write the reason first. The owner sees it, and it goes in the audit log.");
    }
    setBusy(decision);
    setError(null);
    const result = await decideReport(report.report_id, decision, reason);
    setBusy(null);
    if (!result.ok) {
      return setError(result.message);
    }
    onDecided();
  }

  const decisions: { decision: ReportDecision; label: string }[] = [
    { decision: "dismiss", label: "No breach" },
    ...(report.kind === "profile" ? [] : [{ decision: "remove" as const, label: `Remove ${report.kind}` }]),
    { decision: "warn", label: `Warn @${report.owner_username}` },
    ...(report.owner_suspended ? [] : [{ decision: "suspend" as const, label: `Suspend @${report.owner_username}` }]),
  ];

  return (
    <View accessibilityLabel={`Report about ${report.kind}`} style={adminStyles.card}>
      <Text style={adminStyles.heading}>
        {KIND_LABELS[report.kind] ?? report.kind} by @{report.owner_username}
        {report.reports_on_target > 1 ? `, reported ${report.reports_on_target} times` : ""}
      </Text>
      <Text style={adminStyles.cell}>{report.summary}</Text>
      <Text style={adminStyles.muted}>
        @{report.reporter_username}: {report.reason.replaceAll("_", " ")}
        {report.detail ? `. “${report.detail}”` : ""}
      </Text>
      <TextField label="Reason for the decision" value={reason} onChangeText={setReason} />
      <View style={adminStyles.choices}>
        {decisions.map((option) => (
          <Button
            key={option.decision}
            label={option.label}
            variant={option.decision === "dismiss" ? "secondary" : "primary"}
            onPress={() => decide(option.decision)}
            busy={busy === option.decision}
          />
        ))}
      </View>
      <FormError message={error} />
    </View>
  );
}
