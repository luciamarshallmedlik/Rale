import { StyleSheet, View } from "react-native";

import { Logo } from "@/components/logo";

export default function Home() {
  return (
    <View style={styles.container}>
      <Logo size={48} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F2EC",
  },
});
