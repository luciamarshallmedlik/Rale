import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { decideTraderReview, getTraderReviews, type TraderReview, type TraderReviewAction } from "@/lib/admin";

const STATUS_TEXT: Record<string, string> = {
  open: "New",
  asked: "Asked to confirm, waiting for them",
  confirmed: "They confirmed again",
};

/** T5: individual sellers who listed more than the monthly limit. */
export default function TradersScreen() {
  const [reviews, setReviews] = useState<TraderReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getTraderReviews().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setReviews(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  return (
    <AdminPage title="Trader status">
      <Text style={adminStyles.muted}>Individual sellers who listed more than 50 pieces in a month.</Text>
      <FormError message={error} />
      {reviews?.length === 0 ? <Text style={adminStyles.muted}>No sellers are flagged.</Text> : null}
      {reviews?.map((review) => (
        <ReviewCard key={review.review_id} review={review} onDecided={() => setVersion((previous) => previous + 1)} />
      ))}
    </AdminPage>
  );
}

function ReviewCard({ review, onDecided }: { review: TraderReview; onDecided: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<TraderReviewAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const month = new Date(`${review.month}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  async function decide(action: TraderReviewAction) {
    if (!reason.trim()) {
      return setError("Write the reason first. It goes in the audit log, and the seller sees it unless you clear the flag.");
    }
    setBusy(action);
    setError(null);
    const result = await decideTraderReview(review.review_id, action, reason);
    setBusy(null);
    if (!result.ok) {
      return setError(result.message);
    }
    onDecided();
  }

  return (
    <View accessibilityLabel={`Trader review for @${review.username}`} style={adminStyles.card}>
      <Text style={adminStyles.heading}>
        @{review.username}, {review.listings_count} listings in {month}
      </Text>
      <Text style={adminStyles.muted}>{STATUS_TEXT[review.status] ?? review.status}</Text>
      <TextField label="Reason" value={reason} onChangeText={setReason} />
      <View style={adminStyles.choices}>
        {review.status === "asked" ? null : <Button label="Ask them to confirm" onPress={() => decide("ask")} busy={busy === "ask"} />}
        <Button label="Make business seller" onPress={() => decide("make_business")} busy={busy === "make_business"} />
        <Button label="Clear flag" variant="secondary" onPress={() => decide("clear")} busy={busy === "clear"} />
      </View>
      <FormError message={error} />
    </View>
  );
}
