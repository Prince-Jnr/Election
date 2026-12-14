import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { getNetworkStateAsync } from "expo-network";
import { useAgentData } from "../../src/use-agent-data";
import { AgentAssignmentPicker, AgentButton, AgentCard, AgentPage, AgentTitle, agentGreen } from "../../src/agent-ui";
import { listQueue, pendingCount } from "../../src/db";
import { synchronize } from "../../src/sync";

export default function AgentHome() {
  const router = useRouter();
  const { profile, assignment, assignments, loading, refresh, selectAssignment } = useAgentData();
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<Array<{ kind: string; syncState: string; createdAt: number }>>([]);

  const loadQueue = useCallback(async () => {
    setPending(await pendingCount());
    setRecent(await listQueue());
    const network = await getNetworkStateAsync();
    setOnline(network.isInternetReachable ?? network.isConnected ?? false);
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  async function syncNow() {
    setBusy(true);
    try {
      await synchronize();
      await loadQueue();
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const checkin = profile?.recentCheckins[0];
  const latestCheckpoint = profile?.recentCheckpoints[0];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F6F8F6" }}>
      <AgentPage>
        <AgentTitle detail={`${profile?.agent.agentCode ?? "Field agent"} · Live field reporting`}>
          Hello, {profile?.agent.fullName.split(" ")[0] ?? "Agent"}
        </AgentTitle>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          <StatusBadge label={online ? "Online" : "Offline"} />
          <StatusBadge label={`${pending} awaiting sync`} />
        </View>

        <AgentAssignmentPicker assignments={assignments} selectedId={assignment?.id ?? null} onSelect={selectAssignment} />
        {assignment ? (
          <AgentCard>
            <Text style={{ color: "#183721", fontSize: 16, fontWeight: "700" }}>{assignment.pollingUnit.name}</Text>
            <Text style={{ color: "#69766C", marginTop: 3 }}>{assignment.pollingUnit.code} · {assignment.electionName}</Text>
            <Text style={{ color: "#69766C", marginTop: 8 }}>
              Current check-in: {checkin?.type === "CHECK_IN" ? "Checked in" : checkin?.type === "CHECK_OUT" ? "Checked out" : "Not checked in"}
            </Text>
            {latestCheckpoint ? <Text style={{ color: "#69766C", marginTop: 3 }}>Latest checkpoint: {latestCheckpoint.checkpointType.replace(/_/g, " ")}</Text> : null}
          </AgentCard>
        ) : (
          <AgentCard><Text style={{ color: "#69766C" }}>{loading ? "Loading assigned polling unit…" : "No active assignment is available."}</Text></AgentCard>
        )}

        <AgentButton label="Check in / log checkpoint" onPress={() => router.push("/(tabs)/agent-checkin")} disabled={!assignment} />
        <AgentButton label="Submit polling-unit result" onPress={() => router.push("/(tabs)/agent-results")} secondary disabled={!assignment} />
        <AgentButton label="Report incident" onPress={() => router.push("/(tabs)/agent-incidents")} secondary disabled={!assignment} />
        <AgentButton label="Message control room" onPress={() => router.push("/(tabs)/agent-messages")} secondary disabled={!assignment} />
        <AgentButton label={busy ? "Synchronizing…" : `Sync pending updates (${pending})`} onPress={() => void syncNow()} disabled={busy} />

        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 6 }}>Recent offline activity</Text>
          {recent.length === 0 ? <Text style={{ color: "#69766C" }}>No saved activity yet.</Text> : recent.slice(0, 5).map((item, index) => (
            <Text key={`${item.createdAt}-${index}`} style={{ color: "#69766C", fontSize: 12, marginTop: 3 }}>
              {item.kind.replace(/_/g, " ")} · {item.syncState.replace(/_/g, " ")}
            </Text>
          ))}
          {loading && <ActivityIndicator color={agentGreen} style={{ marginTop: 8 }} />}
        </AgentCard>
      </AgentPage>
    </SafeAreaView>
  );
}

function StatusBadge({ label }: { label: string }) {
  return <View style={{ borderRadius: 999, backgroundColor: "#E5F3E8", paddingHorizontal: 10, paddingVertical: 6 }}><Text style={{ color: agentGreen, fontSize: 12, fontWeight: "700" }}>{label}</Text></View>;
}
