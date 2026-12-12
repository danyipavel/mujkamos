import { StyleSheet, Text, View } from "react-native";

export function Placeholder({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.root} accessibilityRole="summary">
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  title: { fontSize: 24, fontWeight: "600" },
  body: { fontSize: 16, textAlign: "center" },
});
