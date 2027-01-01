import { Redirect, Stack } from "expo-router";

import { ServerSync } from "../../components/layout/ServerSync";
import { ServerThemeSync } from "../../components/layout/ServerThemeSync";
import { useAuth } from "../../features/auth/AuthContext";
import { useAppTheme } from "../../theme/ThemeContext";

export default function AppLayout() {
  const { status } = useAuth();
  const { colors } = useAppTheme();

  if (status === "unauthenticated") {
    return <Redirect href="/login" />;
  }

  if (status === "loading") {
    return null;
  }

  return (
    <>
      <ServerThemeSync />
      <ServerSync />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="goals/[id]" />
        <Stack.Screen name="goal-form" />
        <Stack.Screen name="tasks/[id]" />
        <Stack.Screen name="task-form" />
        <Stack.Screen name="dashboard" />
      </Stack>
    </>
  );
}
