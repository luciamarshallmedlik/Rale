import { Redirect } from "expo-router";

/** The admin app opens on the Team page until there are more sections. */
export default function AdminHome() {
  return <Redirect href="/admin/team" />;
}
