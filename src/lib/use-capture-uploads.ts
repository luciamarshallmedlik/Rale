import { useCallback, useEffect, useState } from "react";

import { addToQueue, type CapturedPiece, loadQueue, uploadQueue, type UploadOutcome } from "@/lib/capture-queue";

type UploadStatus = {
  waiting: number;
  error: string | null;
  /** True when retrying won't help today, for example the daily limit. */
  stopped: boolean;
};

// Shared across screens, so the Sell screen and the camera never upload the same queue at once.
let inFlight: Promise<UploadOutcome> | null = null;

function uploadOnce(userId: string): Promise<UploadOutcome> {
  inFlight ??= uploadQueue(userId).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Uploads whatever is waiting, then says how many pieces are still on the phone. */
async function uploadWaiting(userId: string): Promise<UploadStatus> {
  const outcome = await uploadOnce(userId);
  const waiting = (await loadQueue(userId)).length;
  // A piece added just as the last upload finished is still waiting, so go round again.
  if (outcome.ok && waiting > 0) {
    return uploadWaiting(userId);
  }
  return outcome.ok
    ? { waiting, error: null, stopped: false }
    : { waiting, error: outcome.message, stopped: !outcome.retryable };
}

/** Uploads captured pieces in the background and reports how many are still waiting. */
export function useCaptureUploads(userId: string | undefined) {
  const [status, setStatus] = useState<UploadStatus>({ waiting: 0, error: null, stopped: false });

  const upload = useCallback(async () => {
    if (userId) {
      setStatus(await uploadWaiting(userId));
    }
  }, [userId]);

  const add = useCallback(
    async (piece: CapturedPiece) => {
      if (!userId) {
        return;
      }
      await addToQueue(userId, piece);
      setStatus((previous) => ({ ...previous, waiting: previous.waiting + 1 }));
      await upload();
    },
    [userId, upload],
  );

  // Pieces left from an earlier session, for example after the app closed, upload as soon as a screen opens.
  useEffect(() => {
    if (!userId) {
      return;
    }
    uploadWaiting(userId)
      .then(setStatus)
      .catch((error: unknown) => console.error("Resuming capture uploads failed", error));
  }, [userId]);

  return { ...status, upload, add };
}
