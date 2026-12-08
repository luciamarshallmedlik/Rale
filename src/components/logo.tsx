import { StyleSheet, Text } from "react-native";

type LogoProps = {
  size: number;
};

export function Logo({ size }: LogoProps) {
  return (
    <Text
      accessibilityRole="header"
      style={[styles.logo, { fontSize: size, letterSpacing: size * 0.14 }]}
    >
      RALE
    </Text>
  );
}

const styles = StyleSheet.create({
  logo: {
    fontFamily: "BricolageGrotesque_600SemiBold",
    color: "#151413",
  },
});
