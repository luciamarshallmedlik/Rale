import { FunctionsHttpError } from "@supabase/supabase-js";

/** The server function's own message for the user (such as a passed deadline), or `fallback`. Logs the detail. */
export async function functionError(error: unknown, data: unknown, what: string, fallback: string): Promise<{ ok: false; message: string }> {
  console.error(`${what} failed`, error ?? data);
  if (!(error instanceof FunctionsHttpError)) {
    return { ok: false, message: fallback };
  }
  const body: unknown = await error.context.json().catch(() => null);
  const message = typeof body === "object" && body !== null ? Reflect.get(body, "error") : undefined;
  return { ok: false, message: typeof message === "string" ? message : fallback };
}
