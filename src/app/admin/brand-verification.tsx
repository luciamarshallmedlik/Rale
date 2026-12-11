import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { type BrandVerificationRequestForReview, decideBrandVerification, getBrandVerificationQueue } from "@/lib/admin";

/** T4: a Moderator checks Companies House and the email domain, then approves or rejects with a reason. */
export default function BrandVerificationQueueScreen() {
  const [requests, setRequests] = useState<BrandVerificationRequestForReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getBrandVerificationQueue().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setRequests(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  return (
    <AdminPage title="Brand verification">
      <Text style={adminStyles.muted}>
        Check the company is active on Companies House, and that the email is on the brand&apos;s own website domain.
      </Text>
      <FormError message={error} />
      {requests?.length === 0 ? <Text style={adminStyles.muted}>No requests are waiting.</Text> : null}
      {requests?.map((request) => (
        <RequestCard key={request.request_id} request={request} onDecided={() => setVersion((previous) => previous + 1)} />
      ))}
    </AdminPage>
  );
}

function RequestCard({ request, onDecided }: { request: BrandVerificationRequestForReview; onDecided: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    if (!reason.trim()) {
      return setError("Write the reason first. The brand sees it, and it goes in the audit log.");
    }
    setBusy(approve ? "approve" : "reject");
    setError(null);
    const result = await decideBrandVerification(request.request_id, approve, reason);
    setBusy(null);
    if (!result.ok) {
      return setError(result.message);
    }
    onDecided();
  }

  return (
    <View accessibilityLabel={`Request from @${request.username}`} style={adminStyles.card}>
      <Text style={adminStyles.heading}>
        {request.company_name}, @{request.username}
      </Text>
      <Text style={adminStyles.cell}>Companies House number {request.company_number}</Text>
      <Text style={adminStyles.cell}>Contact {request.contact_email}</Text>
      <TextField label="Reason the brand will see" value={reason} onChangeText={setReason} />
      <View style={adminStyles.choices}>
        <Button label="Approve" onPress={() => decide(true)} busy={busy === "approve"} />
        <Button label="Reject" variant="secondary" onPress={() => decide(false)} busy={busy === "reject"} />
      </View>
      <FormError message={error} />
    </View>
  );
}
