import { useCallback, useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAgentData } from "../../src/use-agent-data";
import { AgentAssignmentPicker, AgentButton, AgentCard, AgentField, AgentPage, AgentTitle } from "../../src/agent-ui";
import { client } from "../../src/api";
import { cacheReference, enqueue, getCachedReference } from "../../src/db";
import { synchronize } from "../../src/sync";

interface AgentMessage {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  isPanic: boolean;
  createdAt: string;
}

const QUICK_STATUS = [
  { label: "All safe", body: "Polling unit activity is safe and orderly." },
  { label: "Materials delayed", body: "Polling materials are delayed. Please advise." },
  { label: "Accreditation ongoing", body: "Voter accreditation is ongoing." },
  { label: "Voting ongoing", body: "Voting is ongoing at my assigned polling unit." },
  { label: "Counting started", body: "Counting has started at my assigned polling unit." },
];
const MESSAGE_CACHE_KEY = "polling-unit-agent-messages";

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function AgentMessages() {
  const { profile, assignment, assignments, selectAssignment } = useAgentData();
  const [body, setBody] = useState("");
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const ownerId = profile?.agent.userId;
    if (!ownerId) return;
    const cacheKey = `${MESSAGE_CACHE_KEY}:${ownerId}`;
    const cached = await getCachedReference<AgentMessage[]>(cacheKey);
    if (cached) setMessages(cached);
    try {
      const current = await client.get<AgentMessage[]>("/agents/messages");
      setMessages(current);
      await cacheReference(cacheKey, current);
    } catch {
      if (!cached) setMessages([]);
    }
  }, [profile?.agent.userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function sendMessage(text: string, quickStatus?: string, panic = false) {
    if (!assignment) return;
    if (!panic && !text.trim()) {
      Alert.alert("Write an update", "Enter a short message for the control room.");
      return;
    }
    setBusy(true);
    try {
      const clientId = uuid();
      await enqueue({
        clientId,
        kind: "AGENT_MESSAGE",
        syncState: "WAITING_TO_SYNCHRONIZE",
        payload: {
          clientId,
          agentOwnerUserId: profile?.agent.userId ?? "",
          electionId: assignment.electionId,
          pollingUnitId: assignment.pollingUnitId,
          body: text.trim() || "URGENT: I need assistance at my polling unit.",
          quickStatus: panic ? "PANIC" : quickStatus,
          isUrgent: panic,
          isPanic: panic,
          channel: "MOBILE",
        },
      });
      const result = await synchronize();
      Alert.alert(panic ? "Urgent alert saved" : "Message saved", result.received ? "The control room has received your update." : "Saved on this device. It will retry when connected.");
      setBody("");
      await refresh();
    } catch (error) {
      Alert.alert("Message saved locally", error instanceof Error ? error.message : "The update remains in your offline queue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F6F8F6" }}>
      <AgentPage>
        <AgentTitle detail="Updates are sent privately to control-room staff">Control-room messages</AgentTitle>
        <AgentAssignmentPicker assignments={assignments} selectedId={assignment?.id ?? null} onSelect={selectAssignment} />
        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 8 }}>Quick status</Text>
          {QUICK_STATUS.map((status) => (
            <AgentButton key={status.label} label={status.label} onPress={() => void sendMessage(status.body, status.label.toUpperCase().replace(/ /g, "_"))} secondary disabled={!assignment || busy} />
          ))}
        </AgentCard>
        <AgentCard>
          <AgentField label="Message" value={body} onChangeText={setBody} multiline placeholder="Send an update or ask the control room for guidance." />
          <AgentButton label={busy ? "Sending…" : "Send message"} onPress={() => void sendMessage(body, "TEXT_UPDATE")} disabled={!assignment || busy} />
          <AgentButton label="URGENT · Request assistance" onPress={() => void sendMessage("", "PANIC", true)} secondary disabled={!assignment || busy} />
        </AgentCard>
        <AgentCard>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
            <Text style={{ color: "#183721", fontWeight: "700" }}>Recent conversation</Text>
            <Text onPress={() => void refresh()} accessibilityRole="button" style={{ color: "#15803D", fontWeight: "700" }}>Refresh</Text>
          </View>
          {messages.length === 0 ? <Text style={{ color: "#69766C" }}>No messages yet. New control-room replies appear here when connected.</Text> : messages.slice(0, 20).map((message) => (
            <View key={message.id} style={{ borderTopWidth: 1, borderTopColor: "#E6ECE7", paddingVertical: 9 }}>
              <Text style={{ color: message.direction === "OUTBOUND" ? "#15803D" : message.isPanic ? "#A43F36" : "#59665C", fontSize: 10, fontWeight: "700" }}>
                {message.direction === "OUTBOUND" ? "CONTROL ROOM" : message.isPanic ? "URGENT ALERT" : "YOU"} · {new Date(message.createdAt).toLocaleString()}
              </Text>
              <Text style={{ color: "#25352A", marginTop: 4 }}>{message.body}</Text>
            </View>
          ))}
        </AgentCard>
      </AgentPage>
    </SafeAreaView>
  );
}
