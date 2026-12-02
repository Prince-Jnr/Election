import { Tabs } from "expo-router";
import { Text } from "react-native";
import { colors } from "@ewn/ui-tokens";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.royalBlue,
        tabBarInactiveTintColor: colors.coolGrey,
        tabBarStyle: { backgroundColor: "#fff", borderTopColor: colors.slate200, paddingTop: 4, height: 64 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⌂</Text> }} />
      <Tabs.Screen name="assignments" options={{ title: "Assignments", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>📍</Text> }} />
      <Tabs.Screen name="submit" options={{ title: "Submit", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>＋</Text> }} />
      <Tabs.Screen name="incidents" options={{ title: "Incidents", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⚠</Text> }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⋯</Text> }} />
    </Tabs>
  );
}
