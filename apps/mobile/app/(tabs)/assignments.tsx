import { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { client } from "../../src/api";
import { cacheAssignments, listCachedAssignments } from "../../src/db";
import { colors } from "@ewn/ui-tokens";

interface Assignment { id: string; pollingUnitId: string; status: string; electionId: string }

export default function Assignments() {
  const [items, setItems] = useState<Assignment[]>([]);
  useEffect(() => {
    (async () => {
      try { const d = await client.get<Assignment[]>("/observers/me/assignments"); setItems(d); await cacheAssignments(d); }
      catch { setItems(await listCachedAssignments<Assignment>()); }
    })();
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={{ fontSize: 22, fontWeight: "700", color: colors.midnightNavy }}>Assignments</Text>
        <Text style={{ color: colors.slate500, marginTop: 4, marginBottom: 12 }}>Cached for offline. Pull to sync.</Text>
        {items.length === 0 && <Text style={{ color: colors.slate500 }}>No assignments.</Text>}
        {items.map((a) => (
          <View key={a.id} style={styles.card}>
            <Text style={{ fontFamily: "Courier", color: colors.midnightNavy }}>{a.pollingUnitId.slice(0, 8)}</Text>
            <Text style={{ color: colors.slate500, marginVertical: 4 }}>Status: {a.status}</Text>
            <Pressable style={styles.btn} onPress={() => client.post(`/observers/assignments/${a.id}/status`, { status: "ACCEPTED" }).then(() => setItems((p) => p.map((x) => x.id === a.id ? { ...x, status: "ACCEPTED" } : x)))} accessibilityRole="button"><Text style={{ color: "#fff", fontWeight: "600" }}>Accept</Text></Pressable>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({ card: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.slate200 }, btn: { backgroundColor: colors.royalBlue, borderRadius: 10, paddingVertical: 12, alignItems: "center", minHeight: 46 } });
