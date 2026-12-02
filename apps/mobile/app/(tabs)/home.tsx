import { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { client } from "../../src/api";
import { getUser } from "../../src/secure-store";
import { listCachedAssignments, cacheAssignments, pendingCount, listQueue, syncHistory } from "../../src/db";
import { synchronize } from "../../src/sync";
import { colors } from "@ewn/ui-tokens";
import type { SessionUser } from "@ewn/contracts";

interface Assignment { id: string; pollingUnitId: string; status: string; electionId: string; contestId: string | null }

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [pending, setPending] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [recent, setRecent] = useState<unknown[]>([]);
  const [online, setOnline] = useState(true);

  const load = useCallback(async () => {
    const u = await getUser<SessionUser>(); setUser(u);
    // try server, fall back to cached (offline)
    try {
      const data = await client.get<Assignment[]>("/observers/me/assignments");
      setAssignments(data); await cacheAssignments(data); setOnline(true);
    } catch {
      const cached = await listCachedAssignments<Assignment>(); setAssignments(cached); setOnline(false);
    }
    setPending(await pendingCount());
    setRecent(await syncHistory(5));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function syncNow() { setRefreshing(true); await synchronize(); await load(); setRefreshing(false); }

  const active = assignments.find((a) => a.status === "ACCEPTED" || a.status === "ACTIVE") ?? assignments[0];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={syncNow} />}>
        <Text style={styles.h1}>Hello, {user?.fullName?.split(" ")[0] ?? "Observer"}</Text>
        <Text style={styles.muted}>{user?.roles?.join(" · ") ?? "OBSERVER"}</Text>

        <View style={styles.statusRow}>
          <Badge label={online ? "Online" : "Offline"} tone={online ? colors.successGreen : colors.warningAmber} />
          <Badge label={`${pending} pending sync`} tone={pending > 0 ? colors.warningAmber : colors.coolGrey} />
        </View>

        {/* Active assignment */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Active assignment</Text>
          {active ? (
            <>
              <Text style={styles.mono}>Polling unit {active.pollingUnitId.slice(0, 8)}</Text>
              <Text style={styles.muted}>Status: {active.status}</Text>
              <Pressable style={styles.primary} onPress={() => router.push("/(tabs)/submit")} accessibilityRole="button"><Text style={styles.primaryText}>Capture result</Text></Pressable>
            </>
          ) : <Text style={styles.muted}>No assignment. Pull to sync.</Text>}
        </View>

        {/* Quick actions */}
        <View style={styles.quickRow}>
          <Quick label="Check in" onPress={() => router.push("/(tabs)/assignments")} />
          <Quick label="Incident" onPress={() => router.push("/(tabs)/incidents")} />
          <Quick label="Sync now" onPress={syncNow} />
        </View>

        {/* Recent submissions */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent synchronization</Text>
          {recent.length === 0 ? <Text style={styles.muted}>Nothing yet.</Text> : recent.map((r, i) => <Text key={i} style={styles.muted}>• {JSON.stringify(r)}</Text>)}
        </View>

        <Pressable style={styles.syncBtn} onPress={syncNow}><Text style={styles.primaryText}>Synchronize pending ({pending})</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Badge({ label, tone }: { label: string; tone: string }) { return <View style={[styles.badge, { backgroundColor: tone + "22", borderColor: tone }]}><Text style={{ color: tone, fontSize: 12, fontWeight: "600" }}>{label}</Text></View>; }
function Quick({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable style={styles.quick} onPress={onPress} accessibilityRole="button"><Text style={{ fontWeight: "600", color: colors.royalBlue }}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  demoBanner: { backgroundColor: "#F7900922", borderRadius: 8, padding: 8, marginBottom: 12, alignItems: "center" },
  demoText: { color: "#92400E", fontSize: 11, fontWeight: "700" },
  h1: { fontSize: 24, fontWeight: "700", color: colors.midnightNavy },
  muted: { color: colors.slate500, marginTop: 2 },
  statusRow: { flexDirection: "row", gap: 8, marginVertical: 12 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.slate200 },
  cardTitle: { fontWeight: "700", color: colors.midnightNavy, marginBottom: 8 },
  mono: { fontFamily: "Courier", color: colors.midnightNavy },
  primary: { backgroundColor: colors.royalBlue, borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 12, minHeight: 48 },
  primaryText: { color: "#fff", fontWeight: "600" },
  quickRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  quick: { flex: 1, backgroundColor: "#fff", borderRadius: 12, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: colors.slate200 },
  syncBtn: { backgroundColor: colors.midnightNavy, borderRadius: 12, paddingVertical: 16, alignItems: "center", minHeight: 52, justifyContent: "center" },
});
