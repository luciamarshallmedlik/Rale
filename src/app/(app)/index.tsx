import { Redirect } from "expo-router";

/** There's no Home screen: opening the app, or any link to "/", lands on Shop. */
export default function Index() {
  return <Redirect href="/shop" />;
}
