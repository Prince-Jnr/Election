import { useState } from "react";
import { Alert, Image, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from "expo-audio";
import { incidentCategorySchema, incidentSeveritySchema, type IncidentCategory, type IncidentSeverity } from "@ewn/contracts";
import { useAgentData } from "../../src/use-agent-data";
import { AgentAssignmentPicker, AgentButton, AgentCard, AgentField, AgentPage, AgentTitle } from "../../src/agent-ui";
import { encodeLocalFile, pickFromLibrary, takePhoto } from "../../src/camera";
import { enqueue } from "../../src/db";
import { synchronize } from "../../src/sync";
import type { CapturedEvidence } from "../../src/camera";

const CATEGORIES = incidentCategorySchema.options;
const SEVERITIES = incidentSeveritySchema.options;
type QueuedEvidence = { base64: string; fileName: string; mimeType: string; type: "IMAGE" | "AUDIO"; byteSize: number; capturedAt: string };

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function AgentIncidents() {
  const { profile, assignment, assignments, selectAssignment } = useAgentData();
  const [category, setCategory] = useState<IncidentCategory>("PROCEDURAL_IRREGULARITY");
  const [severity, setSeverity] = useState<IncidentSeverity>("MEDIUM");
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<QueuedEvidence[]>([]);
  const [photo, setPhoto] = useState<CapturedEvidence | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  async function addPhoto(kind: "camera" | "library") {
    try {
      const selected = kind === "camera" ? await takePhoto() : await pickFromLibrary();
      if (!selected?.base64) return;
      const next: QueuedEvidence = {
        base64: selected.base64,
        fileName: `incident-photo-${Date.now()}.jpg`,
        mimeType: selected.mimeType,
        type: "IMAGE",
        byteSize: selected.fileSize ?? Math.floor(selected.base64.length * 0.75),
        capturedAt: new Date().toISOString(),
      };
      setPhoto(selected);
      setEvidence((previous) => [...previous.filter((item) => item.type !== "IMAGE"), next]);
    } catch (error) {
      Alert.alert("Photo unavailable", error instanceof Error ? error.message : "Could not capture photo.");
    }
  }

  async function toggleRecording() {
    try {
      if (recording) {
        await recorder.stop();
        setRecording(false);
        if (!recorder.uri) throw new Error("The audio recording is unavailable.");
        const encoded = await encodeLocalFile(recorder.uri);
        setEvidence((previous) => [
          ...previous.filter((item) => item.type !== "AUDIO"),
          {
            ...encoded,
            fileName: `incident-audio-${Date.now()}.m4a`,
            mimeType: "audio/mp4",
            type: "AUDIO",
            capturedAt: new Date().toISOString(),
          },
        ]);
        Alert.alert("Audio attached", "The voice note will be uploaded with the incident.");
        return;
      }
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error("Microphone permission is required to record an audio note.");
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
    } catch (error) {
      setRecording(false);
      Alert.alert("Audio recording unavailable", error instanceof Error ? error.message : "Could not record audio.");
    }
  }

  async function submit() {
    if (!assignment) return;
    if (description.trim().length < 5) {
      Alert.alert("Add details", "Describe the incident in at least five characters.");
      return;
    }
    setBusy(true);
    try {
      const clientId = uuid();
      await enqueue({
        clientId,
        kind: "INCIDENT",
        syncState: "WAITING_TO_SYNCHRONIZE",
        payload: {
          clientId,
          agentOwnerUserId: profile?.agent.userId ?? "",
          electionId: assignment.electionId,
          pollingUnitId: assignment.pollingUnitId,
          category,
          severity,
          title: `${category.replace(/_/g, " ")} at ${assignment.pollingUnit.code}`,
          description: description.trim(),
          isUrgent: severity === "HIGH" || severity === "CRITICAL",
          isPanic: false,
          source: "OFFLINE_SYNC",
          occurredAt: new Date().toISOString(),
          offlineEvidence: evidence,
        },
      });
      const result = await synchronize();
      Alert.alert("Incident saved", result.received ? "Sent privately to the control room for review." : "Saved on this device. It will retry when connected.");
      setDescription("");
      setEvidence([]);
      setPhoto(null);
    } catch (error) {
      Alert.alert("Incident saved locally", error instanceof Error ? error.message : "The report remains in your offline queue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F6F8F6" }}>
      <AgentPage>
        <AgentTitle detail="Reports stay private until reviewed by control-room staff">Report an incident</AgentTitle>
        <AgentAssignmentPicker assignments={assignments} selectedId={assignment?.id ?? null} onSelect={selectAssignment} />
        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 8 }}>Category</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
            {CATEGORIES.map((item) => (
              <Chip key={item} label={item.replace(/_/g, " ")} selected={category === item} onPress={() => setCategory(item)} />
            ))}
          </View>
        </AgentCard>
        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 8 }}>Severity</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
            {SEVERITIES.map((item) => <Chip key={item} label={item} selected={severity === item} onPress={() => setSeverity(item)} />)}
          </View>
        </AgentCard>
        <AgentCard>
          <AgentField label="What happened?" value={description} onChangeText={setDescription} multiline placeholder="Describe what you observed, when it happened, and who may be affected." />
          <Text style={{ color: "#69766C", fontSize: 11 }}>An incident is recorded as an allegation until independently verified.</Text>
        </AgentCard>
        <AgentCard>
          <Text style={{ color: "#183721", fontWeight: "700" }}>Optional evidence</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <View style={{ flex: 1 }}><AgentButton label="Take photo" onPress={() => void addPhoto("camera")} secondary /></View>
            <View style={{ flex: 1 }}><AgentButton label="Choose photo" onPress={() => void addPhoto("library")} secondary /></View>
          </View>
          {photo ? <Image source={{ uri: photo.uri }} style={{ height: 150, borderRadius: 10, marginTop: 8 }} /> : null}
          <AgentButton label={recording ? "Stop voice note" : "Record voice note"} onPress={() => void toggleRecording()} secondary />
          {evidence.some((item) => item.type === "AUDIO") ? <Text style={{ color: "#15803D", fontSize: 12, marginTop: 4 }}>Voice note attached</Text> : null}
        </AgentCard>
        <AgentButton label={busy ? "Saving…" : "Save incident report"} onPress={() => void submit()} disabled={!assignment || busy || recording} />
      </AgentPage>
    </SafeAreaView>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Text onPress={onPress} accessibilityRole="button" style={{ overflow: "hidden", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: selected ? "#15803D" : "#F2F5F2", color: selected ? "#fff" : "#45534A", fontSize: 11, fontWeight: "600" }}>{label}</Text>;
}
