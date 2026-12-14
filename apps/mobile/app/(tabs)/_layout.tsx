import { useEffect, useState } from "react";
import { Tabs } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { colors } from "@ewn/ui-tokens";
import { getUser } from "../../src/secure-store";
import { addNetworkStateListener, getNetworkStateAsync } from "expo-network";
import { synchronize } from "../../src/sync";
import { registerBackgroundSync } from "../../src/background-sync";

export default function TabLayout() {
  const [agent, setAgent] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    let subscription: ReturnType<typeof addNetworkStateListener> | undefined;
    void getUser<{ roles?: string[] }>().then(async (user) => {
      const isAgent = Boolean(user?.roles?.includes("POLLING_UNIT_AGENT"));
      if (!active) return;
      setAgent(isAgent);
      if (!isAgent) return;
      void registerBackgroundSync().catch((error) => console.warn("Background sync registration failed", error));
      const syncIfOnline = (isReachable?: boolean | null) => {
        if (isReachable) void synchronize().catch((error) => console.warn("Agent sync failed", error));
      };
      void getNetworkStateAsync().then((state) => {
        if (!active) return;
        syncIfOnline(state.isInternetReachable ?? state.isConnected);
        subscription = addNetworkStateListener((nextState) => syncIfOnline(nextState.isInternetReachable ?? nextState.isConnected));
      }).catch((error) => console.warn("Could not read network status for agent sync", error));
    }).catch(() => {
      if (active) setAgent(false);
    });
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  if (agent === null) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color="#15803D" /></View>;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: agent ? "#15803D" : colors.royalBlue,
        tabBarInactiveTintColor: colors.coolGrey,
        tabBarStyle: { backgroundColor: "#fff", borderTopColor: colors.slate200, paddingTop: 4, height: 64 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="home" options={{ href: agent ? null : undefined, title: "Home", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⌂</Text> }} />
      <Tabs.Screen name="assignments" options={{ href: agent ? null : undefined, title: "Assignments", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>📍</Text> }} />
      <Tabs.Screen name="submit" options={{ href: agent ? null : undefined, title: "Submit", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>＋</Text> }} />
      <Tabs.Screen name="incidents" options={{ href: agent ? null : undefined, title: "Incidents", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⚠</Text> }} />
      <Tabs.Screen name="agent-home" options={{ href: agent ? undefined : null, title: "Field", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⌂</Text> }} />
      <Tabs.Screen name="agent-checkin" options={{ href: agent ? undefined : null, title: "Status", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>✓</Text> }} />
      <Tabs.Screen name="agent-results" options={{ href: agent ? undefined : null, title: "Results", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>▤</Text> }} />
      <Tabs.Screen name="agent-incidents" options={{ href: agent ? undefined : null, title: "Incident", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>!</Text> }} />
      <Tabs.Screen name="agent-messages" options={{ href: agent ? undefined : null, title: "Messages", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>✉</Text> }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⋯</Text> }} />
    </Tabs>
  );
}
