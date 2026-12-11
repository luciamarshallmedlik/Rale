import { Redirect } from "expo-router";

/** The admin app opens on the moderation queue. */
export default function AdminHome() {
  return <Redirect href="/admin/reports" />;
}
