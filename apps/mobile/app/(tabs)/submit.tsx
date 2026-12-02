import { useState } from "react";
import { View, Text, TextInput, ScrollView, Pressable, StyleSheet, Image, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { validateResultArithmetic } from "@ewn/domain";
import { colors } from "@ewn/ui-tokens";
import { enqueue, saveDraft } from "../../src/db";
import { synchronize } from "../../src/sync";
import { takePhoto, pickFromLibrary, type CapturedEvidence } from "../../src/camera";

function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; const v = c === "x" ? r : (r & 0x3) | 0x8; return v.toString(16); }); }

export default function SubmitResult() {
  const [electionId, setElectionId] = useState("");
  const [contestId, setContestId] = useState("");
  const [pollingUnitId, setPollingUnitId] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [registeredVoters, setRegisteredVoters] = useState("");
  const [accreditedVoters, setAccreditedVoters] = useState("");
  const [totalBallotsCast, setTotalBallotsCast] = useState("");
  const [validVotes, setValidVotes] = useState("");
  const [invalidVotes, setInvalidVotes] = useState("");
  const [rejectedBallots, setRejectedBallots] = useState("");
  const [candidateVotes, setCandidateVotes] = useState("");
  const [notes, setNotes] = useState("");
  const [evidence, setEvidence] = useState<CapturedEvidence | null>(null);
  const [review, setReview] = useState(false);

  const nums = () => ({
    registeredVoters: Number(registeredVoters || 0),
    accreditedVoters: Number(accreditedVoters || 0),
    totalBallotsCast: Number(totalBallotsCast || 0),
    validVotes: Number(validVotes || 0),
    invalidVotes: Number(invalidVotes || 0),
    rejectedBallots: Number(rejectedBallots || 0),
  });

  const candidateVoteList = () => {
    // single candidate quick-entry; production renders full candidate list
    return candidateId ? [{ candidateId, votes: Number(candidateVotes || 0) }] : [];
  };

  const validation = validateResultArithmetic({ ...nums(), candidateVotes: candidateVoteList() });

  async function capture(kind: "camera" | "library") { const e = kind === "camera" ? await takePhoto() : await pickFromLibrary(); if (e) setEvidence(e); }

  function saveLocalDraft() { saveDraft(`draft-${uuid()}`, "RESULT", { ...nums(), candidateVotes: candidateVoteList(), notes }); Alert.alert("Draft saved", "Saved locally on device."); }

  async function submit() {
    if (!validation.ok) { Alert.alert("Check arithmetic", validation.issues.map((i) => i.message).join("\n")); return; }
    const payload = {
      clientId: uuid(), electionId, contestId, pollingUnitId, ...nums(), candidateVotes: candidateVoteList(), observerNotes: notes, source: "OFFLINE_SYNC", submittedAt: new Date().toISOString(),
    };
    // always save locally first; never silently change counts; then attempt sync
    await enqueue({ clientId: payload.clientId, kind: "RESULT", payload, syncState: "WAITING_TO_SYNCHRONIZE" });
    Alert.alert("Saved", "Saved locally. Synchronizing…");
    const summary = await synchronize();
    Alert.alert("Sync", `Received ${summary.received}, duplicates ${summary.duplicate}, failed ${summary.failed}. Not shown as synchronized until server acknowledges.`);
  }

  if (review) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <Text style={styles.h1}>Review submission</Text>
          <Text style={styles.muted}>Verify every figure. Nothing is silently changed.</Text>
          <View style={styles.card}>
            <Row label="Registered voters" value={registeredVoters} /><Row label="Accredited voters" value={accreditedVoters} /><Row label="Total ballots cast" value={totalBallotsCast} />
            <Row label="Valid votes" value={validVotes} /><Row label="Invalid votes" value={invalidVotes} /><Row label="Rejected ballots" value={rejectedBallots} /><Row label="Candidate votes" value={candidateVotes} />
          </View>
          <View style={styles.card}><Text style={{ fontWeight: "700", color: validation.ok ? colors.successGreen : colors.dangerRed }}>{validation.ok ? "Arithmetic OK" : "Arithmetic issues"}</Text>{validation.issues.map((i, idx) => <Text key={idx} style={{ color: colors.dangerRed, fontSize: 12, marginTop: 4 }}>• {i.message}</Text>)}</View>
          {evidence ? <Image source={{ uri: evidence.uri }} style={styles.preview} /> : null}
          <Pressable style={styles.primary} onPress={submit} accessibilityRole="button"><Text style={styles.primaryText}>Send (save locally + sync)</Text></Pressable>
          <Pressable style={styles.secondary} onPress={() => setReview(false)}><Text>Back to edit</Text></Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.h1}>Capture result</Text>
        <Text style={styles.muted}>Works offline. Validate before sending.</Text>

        <Field label="Election ID" value={electionId} onChange={setElectionId} />
        <Field label="Contest ID" value={contestId} onChange={setContestId} />
        <Field label="Polling unit ID" value={pollingUnitId} onChange={setPollingUnitId} />
        <Field label="Candidate ID" value={candidateId} onChange={setCandidateId} />
        <Field label="Registered voters" value={registeredVoters} onChange={setRegisteredVoters} numeric />
        <Field label="Accredited voters" value={accreditedVoters} onChange={setAccreditedVoters} numeric />
        <Field label="Total ballots cast" value={totalBallotsCast} onChange={setTotalBallotsCast} numeric />
        <Field label="Valid votes" value={validVotes} onChange={setValidVotes} numeric />
        <Field label="Invalid votes" value={invalidVotes} onChange={setInvalidVotes} numeric />
        <Field label="Rejected ballots" value={rejectedBallots} onChange={setRejectedBallots} numeric />
        <Field label="Candidate votes (for entered candidate)" value={candidateVotes} onChange={setCandidateVotes} numeric />
        <Field label="Observer notes" value={notes} onChange={setNotes} />

        {/* result sheet photograph + evidence */}
        <View style={styles.card}>
          <Text style={{ fontWeight: "700", color: colors.midnightNavy, marginBottom: 8 }}>Result sheet photograph &amp; evidence</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable style={styles.secondary} onPress={() => capture("camera")}><Text>📷 Camera</Text></Pressable>
            <Pressable style={styles.secondary} onPress={() => capture("library")}><Text>🖼 Library</Text></Pressable>
          </View>
          {evidence ? <Image source={{ uri: evidence.uri }} style={styles.preview} /> : null}
        </View>

        <View style={styles.card}><Text style={{ fontWeight: "700", color: validation.ok ? colors.successGreen : colors.dangerRed }}>{validation.ok ? "Arithmetic OK" : "Check arithmetic"}</Text>{validation.issues.map((i, idx) => <Text key={idx} style={{ color: colors.dangerRed, fontSize: 12, marginTop: 4 }}>• {i.message}</Text>)}</View>

        <Pressable style={styles.secondary} onPress={saveLocalDraft}><Text>Save draft locally</Text></Pressable>
        <Pressable style={styles.primary} onPress={() => setReview(true)} accessibilityRole="button"><Text style={styles.primaryText}>Review before sending</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, numeric }: { label: string; value: string; onChange: (s: string) => void; numeric?: boolean }) {
  return (<View style={{ marginBottom: 10 }}><Text style={{ fontSize: 12, color: colors.slate500, marginBottom: 4 }}>{label}</Text><TextInput style={styles.input} value={value} onChangeText={onChange} keyboardType={numeric ? "number-pad" : "default"} placeholder={label} /></View>);
}
function Row({ label, value }: { label: string; value: string }) { return <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}><Text style={{ color: colors.slate500 }}>{label}</Text><Text style={{ fontWeight: "600" }}>{value || "0"}</Text></View>; }

const styles = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: "700", color: colors.midnightNavy },
  muted: { color: colors.slate500, marginBottom: 12, marginTop: 4 },
  input: { backgroundColor: "#fff", borderColor: colors.slate200, borderWidth: 1, borderRadius: 10, padding: 12, minHeight: 46, fontSize: 16 },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginVertical: 8, borderWidth: 1, borderColor: colors.slate200 },
  primary: { backgroundColor: colors.royalBlue, borderRadius: 12, paddingVertical: 16, alignItems: "center", marginTop: 8, minHeight: 52, justifyContent: "center" },
  primaryText: { color: "#fff", fontWeight: "600" },
  secondary: { borderWidth: 1, borderColor: colors.slate300, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, alignItems: "center", marginTop: 8, backgroundColor: "#fff" },
  preview: { width: "100%", height: 200, borderRadius: 10, marginTop: 10 },
});
