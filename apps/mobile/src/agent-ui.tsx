import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Location from "expo-location";
import { colors } from "@ewn/ui-tokens";
import type { AgentAssignment } from "./use-agent-data";

export const agentGreen = "#15803D";

export function AgentPage({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function AgentTitle({ children, detail }: { children: ReactNode; detail?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.title}>{children}</Text>
      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
    </View>
  );
}

export function AgentCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function AgentAssignmentPicker({
  assignments,
  selectedId,
  onSelect,
}: {
  assignments: AgentAssignment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (assignments.length === 0) {
    return <AgentCard><Text style={styles.muted}>No active polling-unit assignment is cached.</Text></AgentCard>;
  }
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>Assigned polling unit and election</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {assignments.map((item) => {
          const active = item.id === selectedId;
          return (
            <Pressable
              key={item.id}
              onPress={() => onSelect(item.id)}
              style={[styles.assignment, active && styles.assignmentActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.assignmentCode, active && { color: "#fff" }]}>{item.pollingUnit.code}</Text>
              <Text numberOfLines={1} style={[styles.assignmentName, active && { color: "#E8F5EC" }]}>{item.electionName}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function AgentButton({
  label,
  onPress,
  secondary = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary && styles.secondary, disabled && { opacity: 0.5 }]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

export function AgentField({
  label,
  value,
  onChangeText,
  numeric = false,
  multiline = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  numeric?: boolean;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType={numeric ? "number-pad" : "default"}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        style={[styles.input, multiline && { minHeight: 100, textAlignVertical: "top" }]}
        value={value}
      />
    </View>
  );
}

export async function getCheckinLocation() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error("Location access is required for a GPS check-in. Enable it in device settings.");
  const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return {
    latitude: current.coords.latitude,
    longitude: current.coords.longitude,
    gpsAccuracyMeters: current.coords.accuracy ?? undefined,
  };
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 28, backgroundColor: "#F6F8F6", flexGrow: 1 },
  title: { color: "#16351F", fontSize: 23, fontWeight: "700" },
  muted: { color: colors.slate600, fontSize: 13, marginTop: 4 },
  label: { color: "#46544A", fontSize: 12, fontWeight: "600", marginBottom: 5 },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#E1E9E2" },
  assignment: { minWidth: 150, maxWidth: 210, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 11, backgroundColor: "#fff", borderWidth: 1, borderColor: "#D7E1D8" },
  assignmentActive: { backgroundColor: agentGreen, borderColor: agentGreen },
  assignmentCode: { color: "#1C3924", fontSize: 12, fontWeight: "700" },
  assignmentName: { color: "#69766C", fontSize: 10, marginTop: 3 },
  button: { minHeight: 48, borderRadius: 11, paddingHorizontal: 14, paddingVertical: 13, backgroundColor: agentGreen, alignItems: "center", justifyContent: "center", marginVertical: 4 },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  secondary: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#B7CCB9" },
  secondaryText: { color: "#23412A" },
  input: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "#CFD9D0", backgroundColor: "#fff", color: "#1B2B1F", fontSize: 15 },
});
