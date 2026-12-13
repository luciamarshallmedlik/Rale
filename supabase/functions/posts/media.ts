// P1: Mux addresses for video and audio posts. Plain TypeScript, so the app's tests cover it.
/** Three frames, at a quarter, half and three quarters through, for the automated check to look at. */
export function videoFrameUrls(playbackId: string, durationSeconds: number): string[] {
  if (!(durationSeconds > 0)) {
    return [`https://image.mux.com/${playbackId}/thumbnail.jpg?width=1280`];
  }
  return [0.25, 0.5, 0.75].map(
    (share) => `https://image.mux.com/${playbackId}/thumbnail.jpg?width=1280&time=${Math.round(durationSeconds * share * 10) / 10}`,
  );
}

/** Reads a Mux-Signature header, "t=<seconds>,v1=<hex>". Returns null if it isn't one. */
export function readSignatureHeader(header: string): { timestamp: number; signatures: string[] } | null {
  const parts = header.split(",").map((part) => part.trim().split("="));
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1]);
  const signatures = parts.filter(([key, value]) => key === "v1" && /^[0-9a-f]+$/.test(value ?? "")).map(([, value]) => value);
  return Number.isInteger(timestamp) && signatures.length > 0 ? { timestamp, signatures } : null;
}

export const SIGNATURE_TOLERANCE_SECONDS = 300;
