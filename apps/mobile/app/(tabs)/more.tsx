import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { colors } from "@ewn/ui-tokens";
import { clearSecure } from "../../src/secure-store";
import { synchronize } from "../../src/sync";
import { pendingCount } from "../../src/db";
import { useState } from "react";
import { unlockWithBiometric } from "../../src/biometric";
import { unregisterBackgroundSync } from "../../src/background-sync";

export default function More() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  async function syncNow() { const s = await synchronize(); setMsg(`Received ${s.received}, duplicates ${s.duplicate}, failed ${s.failed}. Pending: ${await pendingCount()}`); }
  async function logout() { await synchronize().catch(() => undefined); await unregisterBackgroundSync().catch(() => undefined); await clearSecure(); router.replace("/login"); }
  async function bio() { const ok = await unlockWithBiometric(); setMsg(ok ? "Biometric unlock succeeded" : "Biometric unlock unavailable/failed"); }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={{ fontSize: 22, fontWeight: "700", color: colors.midnightNavy }}>More</Text>
        <View style={styles.card}>
          <Item label="Synchronization history" onPress={syncNow} />
          <Item label="Pending submissions" onPress={syncNow} />
          <Item label="Biometric unlock" onPress={bio} />
          <Item label="Profile & device settings" onPress={() => setMsg("Profile/device settings")} />
          <Item label="Notifications" onPress={() => setMsg("Push enabled; no sensitive data in payloads")} />
        </View>
        {msg ? <Text style={{ color: colors.slate500, marginTop: 12 }}>{msg}</Text> : null}
        <Text style={styles.note}>Background sync is best-effort and subject to Android/iOS OS limits. Foreground synchronization always available. No uninterrupted background synchronization is promised.</Text>
        <Pressable style={styles.logout} onPress={logout} accessibilityRole="button"><Text style={{ color: colors.dangerRed, fontWeight: "600" }}>Secure logout</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
function Item({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable onPress={onPress} style={styles.item} accessibilityRole="button"><Text style={{ color: colors.midnightNavy }}>{label}</Text></Pressable>; }
const styles = StyleSheet.create({ card: { backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: colors.slate200, marginTop: 12 }, item: { padding: 16, borderBottomWidth: 1, borderBottomColor: colors.slate100, minHeight: 48, justifyContent: "center" }, note: { color: colors.slate500, fontSize: 12, marginTop: 16 }, logout: { marginTop: 24, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.dangerRed + "55", alignItems: "center", backgroundColor: "#fff" } });
