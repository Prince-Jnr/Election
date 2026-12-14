import { useEffect, useMemo, useState } from "react";
import { Alert, Image, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { validateResultArithmetic } from "@ewn/domain";
import { useAgentData } from "../../src/use-agent-data";
import { AgentAssignmentPicker, AgentButton, AgentCard, AgentField, AgentPage, AgentTitle } from "../../src/agent-ui";
import { enqueue } from "../../src/db";
import { pickFromLibrary, takePhoto } from "../../src/camera";
import type { CapturedEvidence } from "../../src/camera";
import { synchronize } from "../../src/sync";

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function numericValue(value: string) {
  return /^\d+$/.test(value) ? Number(value) : 0;
}

export default function AgentResults() {
  const { profile, assignment, assignments, selectAssignment } = useAgentData();
  const [registeredVoters, setRegisteredVoters] = useState("");
  const [accreditedVoters, setAccreditedVoters] = useState("");
  const [totalBallotsCast, setTotalBallotsCast] = useState("");
  const [invalidVotes, setInvalidVotes] = useState("");
  const [rejectedBallots, setRejectedBallots] = useState("");
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<CapturedEvidence | null>(null);
  const [busy, setBusy] = useState(false);

  const parties = useMemo(() => {
    const grouped = new Map<string, { key: string; label: string; candidateId: string }>();
    for (const option of assignment?.ballotOptions ?? []) {
      const key = option.partyId ?? option.partyAbbreviation ?? option.candidateId;
      if (!grouped.has(key)) {
        grouped.set(key, {
          key,
          label: option.partyAbbreviation ?? option.partyName ?? option.candidateName,
          candidateId: option.candidateId,
        });
      }
    }
    return [...grouped.values()];
  }, [assignment]);

  useEffect(() => {
    if (!assignment) return;
    setRegisteredVoters(String(assignment.pollingUnit.registeredVoters ?? ""));
    setVotes({});
    setPhoto(null);
  }, [assignment?.id]);

  const partyVotes = parties.map((party) => ({ candidateId: party.candidateId, votes: numericValue(votes[party.key] ?? "") }));
  const validVotes = partyVotes.reduce((sum, item) => sum + item.votes, 0);
  const numbers = {
    registeredVoters: numericValue(registeredVoters),
    accreditedVoters: numericValue(accreditedVoters),
    totalBallotsCast: numericValue(totalBallotsCast),
    validVotes,
    invalidVotes: numericValue(invalidVotes),
    rejectedBallots: numericValue(rejectedBallots),
  };
  const arithmetic = validateResultArithmetic({ ...numbers, candidateVotes: partyVotes });

  async function capturePhoto(kind: "camera" | "library") {
    try {
      const captured = kind === "camera" ? await takePhoto() : await pickFromLibrary();
      if (!captured) return;
      if (!captured.base64) throw new Error("Could not read the selected photo. Please try again.");
      setPhoto(captured);
    } catch (error) {
      Alert.alert("Photo unavailable", error instanceof Error ? error.message : "Could not capture photo.");
    }
  }

  async function submit() {
    if (!assignment || !assignment.contestId && !assignment.contests[0]?.id) {
      Alert.alert("Assignment incomplete", "Your assigned election has no contest configured. Contact the control room.");
      return;
    }
    if (!photo?.base64) {
      Alert.alert("Result sheet photo required", "Capture or select a clear photo of the official result sheet.");
      return;
    }
    if (!arithmetic.ok) {
      Alert.alert("Check the figures", arithmetic.issues.map((issue) => issue.message).join("\n"));
      return;
    }

    setBusy(true);
    try {
      const clientId = uuid();
      await enqueue({
        clientId,
        kind: "RESULT",
        syncState: "WAITING_TO_SYNCHRONIZE",
        payload: {
          clientId,
          agentOwnerUserId: profile?.agent.userId ?? "",
          electionId: assignment.electionId,
          contestId: assignment.contestId ?? assignment.contests[0]!.id,
          pollingUnitId: assignment.pollingUnitId,
          ...numbers,
          candidateVotes: partyVotes,
          observerNotes: "Submitted by polling-unit agent",
          source: "OFFLINE_SYNC",
          submittedAt: new Date().toISOString(),
          offlineEvidence: [{
            base64: photo.base64,
            fileName: `result-sheet-${Date.now()}.jpg`,
            mimeType: photo.mimeType,
            type: "RESULT_SHEET",
            byteSize: photo.fileSize ?? Math.floor(photo.base64.length * 0.75),
            capturedAt: new Date().toISOString(),
          }],
        },
      });
      const summary = await synchronize();
      Alert.alert("Result saved", summary.received ? "Submitted and queued for verification. It is not public until reviewed." : "Saved on this device with its photo. It will retry when a connection is available.");
      setVotes({});
      setPhoto(null);
    } catch (error) {
      Alert.alert("Submission saved locally", error instanceof Error ? error.message : "The result remains in your offline queue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F6F8F6" }}>
      <AgentPage>
        <AgentTitle detail="Results enter verification and are never published directly">Submit result</AgentTitle>
        <AgentAssignmentPicker assignments={assignments} selectedId={assignment?.id ?? null} onSelect={selectAssignment} />
        {assignment ? (
          <>
            <AgentCard>
              <Text style={{ color: "#183721", fontWeight: "700", marginBottom: 8 }}>Party totals · {assignment.pollingUnit.code}</Text>
              {parties.map((party) => (
                <AgentField
                  key={party.key}
                  label={party.label}
                  numeric
                  value={votes[party.key] ?? ""}
                  onChangeText={(value) => /^\d*$/.test(value) && setVotes((prev) => ({ ...prev, [party.key]: value }))}
                />
              ))}
              {parties.length === 0 ? <Text style={{ color: "#9B3D36" }}>No ballot party data is configured for this assignment.</Text> : null}
            </AgentCard>
            <AgentCard>
              <AgentField label="Registered voters" numeric value={registeredVoters} onChangeText={(value) => /^\d*$/.test(value) && setRegisteredVoters(value)} />
              <AgentField label="Accredited voters" numeric value={accreditedVoters} onChangeText={(value) => /^\d*$/.test(value) && setAccreditedVoters(value)} />
              <AgentField label="Total ballots cast" numeric value={totalBallotsCast} onChangeText={(value) => /^\d*$/.test(value) && setTotalBallotsCast(value)} />
              <AgentField label="Invalid votes" numeric value={invalidVotes} onChangeText={(value) => /^\d*$/.test(value) && setInvalidVotes(value)} />
              <AgentField label="Rejected ballots" numeric value={rejectedBallots} onChangeText={(value) => /^\d*$/.test(value) && setRejectedBallots(value)} />
              <Text style={{ color: arithmetic.ok ? "#15803D" : "#A43F36", fontWeight: "700" }}>
                {arithmetic.ok ? `Arithmetic check passed · ${validVotes} valid votes` : arithmetic.issues[0]?.message ?? "Enter all result figures."}
              </Text>
            </AgentCard>
            <AgentCard>
              <Text style={{ color: "#183721", fontWeight: "700" }}>Official result sheet photo *</Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <View style={{ flex: 1 }}><AgentButton label="Take photo" onPress={() => void capturePhoto("camera")} secondary /></View>
                <View style={{ flex: 1 }}><AgentButton label="Choose photo" onPress={() => void capturePhoto("library")} secondary /></View>
              </View>
              {photo ? <Image source={{ uri: photo.uri }} style={{ height: 190, borderRadius: 10, marginTop: 8 }} /> : <Text style={{ color: "#69766C", fontSize: 12, marginTop: 8 }}>The photo is kept with the offline submission and uploaded before the result syncs.</Text>}
            </AgentCard>
            <AgentButton label={busy ? "Saving…" : "Save result and sync"} onPress={() => void submit()} disabled={busy || parties.length === 0} />
          </>
        ) : <AgentCard><Text style={{ color: "#69766C" }}>No active assignment is available.</Text></AgentCard>}
      </AgentPage>
    </SafeAreaView>
  );
}
