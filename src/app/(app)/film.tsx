import { Redirect } from "expo-router";

/** The Sell button in the middle of the tab bar needs a route of its own; it opens the camera rather than this page. */
export default function Film() {
  return <Redirect href="/capture" />;
}
