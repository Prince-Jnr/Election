import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAgentData } from "../../src/use-agent-data";
import { AgentAssignmentPicker, AgentButton, AgentCard, AgentPage, AgentTitle, getCheckinLocation } from "../../src/agent-ui";
import { enqueue } from "../../src/db";
import { synchronize } from "../../src/sync";
import type { AgentCheckpointType } from "@ewn/contracts";

const CHECKPOINTS: Array<{ type: AgentCheckpointType; label: string }> = [
  { type: "ARRIVAL", label: "Arrival" },
  { type: "MATERIALS_ARRIVED", label: "Materials arrived" },
  { type: "ACCREDITATION_STARTED", label: "Accreditation started" },
  { type: "VOTING_STARTED", label: "Voting started" },
  { type: "VOTING_CLOSED", label: "Voting closed" },
  { type: "COUNTING_STARTED", label: "Counting started" },
  { type: "COUNTING_ENDED", label: "Counting ended" },
];

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function AgentCheckin() {
  const { profile, assignment, assignments, selectAssignment } = useAgentData();
  const [busy, setBusy] = useState(false);

  async function queueCheckin(type: "CHECK_IN" | "CHECK_OUT") {
    if (!assignment) return;
    setBusy(true);
    try {
      const location = await getCheckinLocation();
      const clientId = uuid();
      await enqueue({
        clientId,
        kind: "AGENT_CHECK_IN",
        syncState: "WAITING_TO_SYNCHRONIZE",
        payload: {
          clientId,
          agentOwnerUserId: profile?.agent.userId ?? "",
          type,
          electionId: assignment.electionId,
          pollingUnitId: assignment.pollingUnitId,
          ...location,
          occurredAt: new Date().toISOString(),
          channel: "MOBILE",
        },
      });
      const result = await synchronize();
      Alert.alert("Check-in saved", result.received || result.duplicate ? "SEMS has acknowledged this check-in." : "Saved on this device. It will retry when a connection is available.");
    } catch (error) {
      Alert.alert("Could not check in", error instanceof Error ? error.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function queueCheckpoint(checkpointType: AgentCheckpointType) {
    if (!assignment) return;
    setBusy(true);
    try {
      const clientId = uuid();
      await enqueue({
        clientId,
        kind: "AGENT_CHECKPOINT",
        syncState: "WAITING_TO_SYNCHRONIZE",
        payload: {
          clientId,
          agentOwnerUserId: profile?.agent.userId ?? "",
          checkpointType,
          electionId: assignment.electionId,
          pollingUnitId: assignment.pollingUnitId,
          occurredAt: new Date().toISOString(),
          channel: "MOBILE",
        },
      });
      const result = await synchronize();
      Alert.alert("Checkpoint saved", result.received || result.duplicate ? "SEMS has acknowledged this checkpoint." : "Stored locally and will retry when online.");
    } catch (error) {
      Alert.alert("Checkpoint saved locally", error instanceof Error ? error.message : "It will retry when the app can connect.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F6F8F6" }}>
      <AgentPage>
        <AgentTitle detail="Your assigned polling unit only">Check in &amp; checkpoints</AgentTitle>
        <AgentAssignmentPicker assignments={assignments} selectedId={assignment?.id ?? null} onSelect={selectAssignment} />
        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 4 }}>Attendance</Text>
          <Text style={{ color: "#69766C", fontSize: 12 }}>GPS permission is requested when you check in or out. The timestamp and location are saved with the activity.</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <View style={{ flex: 1 }}><AgentButton label={busy ? "Getting location…" : "Check in"} onPress={() => void queueCheckin("CHECK_IN")} disabled={!assignment || busy} /></View>
            <View style={{ flex: 1 }}><AgentButton label="Check out" onPress={() => void queueCheckin("CHECK_OUT")} secondary disabled={!assignment || busy} /></View>
          </View>
        </AgentCard>
        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 4 }}>Polling-day checkpoints</Text>
          <Text style={{ color: "#69766C", fontSize: 12, marginBottom: 8 }}>Each checkpoint is timestamped and saved offline until acknowledged.</Text>
          {CHECKPOINTS.map(({ type, label }) => (
            <AgentButton key={type} label={label} onPress={() => void queueCheckpoint(type)} secondary disabled={!assignment || busy} />
          ))}
        </AgentCard>
      </AgentPage>
    </SafeAreaView>
  );
}
