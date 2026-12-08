import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Logo } from "@/components/logo";
import { colors } from "@/constants/colors";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const [error, setError] = useState<string | null>(null);

  async function logOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Log out failed", signOutError);
      setError("We couldn't log you out. Try again.");
    }
  }

  return (
    <View style={styles.container}>
      <Logo size={48} />
      <FormError message={error} />
      <Button label="Log out" variant="secondary" onPress={logOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
    backgroundColor: colors.background,
  },
});
