import { useState } from "react";
import { View, Text, TextInput, ScrollView, Pressable, StyleSheet, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@ewn/ui-tokens";
import { enqueue } from "../../src/db";
import { synchronize } from "../../src/sync";

function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; const v = c === "x" ? r : (r & 0x3) | 0x8; return v.toString(16); }); }
const CATEGORIES = ["VIOLENCE","INTIMIDATION","VOTER_SUPPRESSION_ALLEGATION","VOTE_BUYING_ALLEGATION","BALLOT_INTERFERENCE","PROCEDURAL_IRREGULARITY","POLLING_DISRUPTION","LOGISTICS_ISSUE","ACCESSIBILITY_ISSUE","EQUIPMENT_MALFUNCTION","SECURITY_CONCERN","OTHER"];

export default function Incidents() {
  const [electionId, setElectionId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("PROCEDURAL_IRREGULARITY");

  async function submit() {
    if (title.length < 3 || description.length < 5) { Alert.alert("Add detail", "Title ≥3 and description ≥5 chars."); return; }
    const payload = { clientId: uuid(), electionId, category, severity: "MEDIUM", title, description, source: "OFFLINE_SYNC", isPublic: false };
    await enqueue({ clientId: payload.clientId, kind: "INCIDENT", payload, syncState: "WAITING_TO_SYNCHRONIZE" });
    const s = await synchronize();
    Alert.alert("Incident saved", `Reported as allegation. Sync received ${s.received}, failed ${s.failed}.`, [{ text: "OK" }]);
    setTitle(""); setDescription("");
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 22, fontWeight: "700", color: colors.midnightNavy }}>Report incident</Text>
        <Text style={{ color: colors.slate500, marginVertical: 8 }}>Reported as an allegation until verified. Works offline.</Text>
        <TextInput style={styles.input} placeholder="Election ID" value={electionId} onChangeText={setElectionId} />
        <TextInput style={styles.input} placeholder="Title" value={title} onChangeText={setTitle} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 8 }}>
          {CATEGORIES.map((c) => (<Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && { backgroundColor: colors.royalBlue }]}><Text style={{ color: category === c ? "#fff" : colors.slate600, fontSize: 11 }}>{c.replace(/_/g, " ")}</Text></Pressable>))}
        </ScrollView>
        <TextInput style={[styles.input, { height: 120, textAlignVertical: "top" }]} placeholder="Description" value={description} onChangeText={setDescription} multiline />
        <Pressable style={styles.primary} onPress={submit} accessibilityRole="button"><Text style={{ color: "#fff", fontWeight: "600" }}>Submit incident</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({ input: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.slate200, borderRadius: 10, padding: 12, marginVertical: 6, minHeight: 46 }, chip: { borderWidth: 1, borderColor: colors.slate300, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#fff" }, primary: { backgroundColor: colors.royalBlue, borderRadius: 12, paddingVertical: 16, alignItems: "center", marginTop: 12, minHeight: 52 } });
