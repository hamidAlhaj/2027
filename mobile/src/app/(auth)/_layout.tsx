import { Redirect, Stack } from "expo-router";

import { useAuth } from "../../features/auth/AuthContext";
import { useAppTheme } from "../../theme/ThemeContext";

export default function AuthLayout() {
  const { status } = useAuth();
  const { colors } = useAppTheme();

  if (status === "authenticated") {
    return <Redirect href="/" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
