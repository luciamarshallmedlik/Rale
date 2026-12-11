import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { colors } from "@/constants/theme";
import { decideReport, getHeldPostPhotos, getModerationQueue, type QueuedReport, type ReportDecision, reviewHeldPost } from "@/lib/admin";

const KIND_LABELS: Record<string, string> = { listing: "Listing", message: "Message", profile: "Account", post: "Post", comment: "Comment" };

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
      {reports?.map((report) =>
        report.reason === "failed_automated_check" ? (
          <HeldPostCard key={report.report_id} report={report} onDecided={() => setVersion((previous) => previous + 1)} />
        ) : (
          <ReportCard key={report.report_id} report={report} onDecided={() => setVersion((previous) => previous + 1)} />
        ),
      )}
    </AdminPage>
  );
}

/** P3: a post the automated check held. Publishing copies its photos to the public bucket first. */
function HeldPostCard({ report, onDecided }: { report: QueuedReport; onDecided: () => void }) {
  const [reason, setReason] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState<"publish" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getHeldPostPhotos(report.report_id).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setPhotos(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [report.report_id]);

  async function review(approve: boolean) {
    if (!reason.trim()) {
      return setError("Write the reason first. The author sees it, and it goes in the audit log.");
    }
    setBusy(approve ? "publish" : "remove");
    setError(null);
    const result = await reviewHeldPost(report.report_id, approve, reason);
    setBusy(null);
    if (!result.ok) {
      return setError(result.message);
    }
    onDecided();
  }

  return (
    <View accessibilityLabel="Held post" style={adminStyles.card}>
      <Text style={adminStyles.heading}>Post by @{report.owner_username}, held by the automated check</Text>
      <Text style={adminStyles.muted}>{report.detail}</Text>
      <Text style={adminStyles.cell}>{report.summary}</Text>
      {photos.length > 0 ? (
        <View style={adminStyles.choices}>
          {photos.map((url, index) => (
            <Image key={url} source={url} accessibilityLabel={`Held photo ${index + 1}`} style={styles.photo} contentFit="cover" />
          ))}
        </View>
      ) : null}
      <TextField label="Reason for the decision" value={reason} onChangeText={setReason} />
      <View style={adminStyles.choices}>
        <Button label="Publish post" onPress={() => review(true)} busy={busy === "publish"} />
        <Button label="Remove post" variant="secondary" onPress={() => review(false)} busy={busy === "remove"} />
      </View>
      <FormError message={error} />
    </View>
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
      {report.kind === "post" ? (
        <Pressable accessibilityRole="link" onPress={() => router.push(`/post/${report.target_id}`)}>
          <Text style={styles.link}>Open the post</Text>
        </Pressable>
      ) : null}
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

const styles = StyleSheet.create({
  photo: {
    width: 140,
    height: 180,
    borderRadius: 8,
    backgroundColor: colors.placeholder,
  },
  link: {
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
