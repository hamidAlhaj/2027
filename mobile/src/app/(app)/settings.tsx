import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer } from "../../components/layout/Screen";
import { StackHeader } from "../../components/layout/StackHeader";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useAuth } from "../../features/auth/AuthContext";
import { formatDateOnly } from "../../lib/dates";
import { API_BASE_URL, getApiErrorMessage } from "../../services/api/client";
import { queryKeys } from "../../services/api/queryKeys";
import { getSettings, updateSettings } from "../../services/api/settings";
import { useAppTheme } from "../../theme/ThemeContext";
import type { ThemePreference } from "../../types/api";

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: "sunny-outline" | "moon-outline";
}> = [
  {
    value: "light",
    label: "Light",
    description: "Bright surfaces for daytime planning.",
    icon: "sunny-outline",
  },
  {
    value: "dark",
    label: "Dark",
    description: "Lower contrast for evening focus.",
    icon: "moon-outline",
  },
];

export default function SettingsScreen() {
  const { user, logout } = useAuth();
  const { theme, colors, setTheme } = useAppTheme();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
    staleTime: 60_000,
  });

  const themeMutation = useMutation({
    mutationFn: (variables: {
      nextTheme: ThemePreference;
      previousTheme: ThemePreference;
    }) => updateSettings({ theme: variables.nextTheme }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
    },
    onError: (error, variables) => {
      setTheme(variables.previousTheme);
      Alert.alert("Unable to update theme", getApiErrorMessage(error));
    },
  });

  const handleSelectTheme = (nextTheme: ThemePreference) => {
    if (nextTheme === theme || themeMutation.isPending) return;

    const previousTheme = theme;
    setTheme(nextTheme);
    themeMutation.mutate({ nextTheme, previousTheme });
  };

  const handleSignOut = () => {
    Alert.alert(
      "Sign out",
      "You will need to sign in again to access your planner on this device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => {
            setSigningOut(true);
            void logout().finally(() => setSigningOut(false));
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer>
      <StackHeader title="Settings" subtitle="Account and appearance" />

      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Account
          </Text>
          <Card style={styles.card}>
            <View style={styles.accountRow}>
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: colors.brandSoft },
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={22}
                  color={colors.brand}
                />
              </View>
              <View style={styles.accountText}>
                <Text
                  style={[styles.accountEmail, { color: colors.textPrimary }]}
                  numberOfLines={1}
                >
                  {user?.email ?? "Signed in"}
                </Text>
                <Text
                  style={[styles.accountMeta, { color: colors.textSecondary }]}
                >
                  {user?.createdAt
                    ? `Member since ${formatDateOnly(user.createdAt)}`
                    : "Private planner account"}
                </Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text style={[styles.noteText, { color: colors.textSecondary }]}>
              Your goals, tasks, calendar, time entries and settings are private
              to this account and stay in sync with the web planner.
            </Text>

            <Button
              label={signingOut ? "Signing out..." : "Sign out"}
              variant="dangerGhost"
              onPress={handleSignOut}
              loading={signingOut}
              disabled={signingOut}
              icon={
                <Ionicons
                  name="log-out-outline"
                  size={18}
                  color={colors.crimson}
                />
              }
            />
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Appearance
          </Text>
          <Card style={styles.card}>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              Choose how 2027 Planner looks on this device. Your preference is
              saved to your account.
            </Text>

            {THEME_OPTIONS.map((option) => {
              const selected = theme === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => handleSelectTheme(option.value)}
                  disabled={themeMutation.isPending}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${option.label} theme`}
                  style={({ pressed }) => [
                    styles.themeOption,
                    {
                      backgroundColor: selected
                        ? colors.brandSoft
                        : colors.surfaceMuted,
                      borderColor: selected ? colors.brand : colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.themeIcon,
                      {
                        backgroundColor: selected
                          ? colors.surface
                          : colors.surface,
                      },
                    ]}
                  >
                    <Ionicons
                      name={option.icon}
                      size={20}
                      color={selected ? colors.brand : colors.textSecondary}
                    />
                  </View>
                  <View style={styles.themeText}>
                    <Text
                      style={[
                        styles.themeLabel,
                        { color: colors.textPrimary },
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text
                      style={[
                        styles.themeDescription,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {option.description}
                    </Text>
                  </View>
                  <Ionicons
                    name={
                      selected
                        ? "checkmark-circle"
                        : "ellipse-outline"
                    }
                    size={22}
                    color={selected ? colors.brand : colors.textMuted}
                  />
                </Pressable>
              );
            })}

            {themeMutation.isPending ? (
              <Text style={[styles.savingText, { color: colors.textMuted }]}>
                Saving theme preference...
              </Text>
            ) : settingsQuery.isError ? (
              <Text style={[styles.errorText, { color: colors.crimson }]}>
                Could not load saved settings:{" "}
                {getApiErrorMessage(settingsQuery.error)}
              </Text>
            ) : null}
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            About
          </Text>
          <Card style={styles.card}>
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>
                App version
              </Text>
              <Text style={[styles.aboutValue, { color: colors.textPrimary }]}>
                1.0.0
              </Text>
            </View>
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>
                Planner year
              </Text>
              <Text style={[styles.aboutValue, { color: colors.textPrimary }]}>
                {settingsQuery.data?.year ?? 2027}
              </Text>
            </View>
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>
                API
              </Text>
              <Text
                style={[styles.aboutValue, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {API_BASE_URL}
              </Text>
            </View>
          </Card>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 18,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  card: {
    gap: 12,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  accountText: {
    flex: 1,
    gap: 2,
  },
  accountEmail: {
    fontSize: 15,
    fontWeight: "700",
  },
  accountMeta: {
    fontSize: 12,
  },
  divider: {
    height: 1,
  },
  noteText: {
    fontSize: 13,
    lineHeight: 19,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  themeOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  themeIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  themeText: {
    flex: 1,
    gap: 2,
  },
  themeLabel: {
    fontSize: 15,
    fontWeight: "700",
  },
  themeDescription: {
    fontSize: 12,
  },
  savingText: {
    fontSize: 12,
    textAlign: "center",
  },
  errorText: {
    fontSize: 12,
    textAlign: "center",
  },
  aboutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  aboutLabel: {
    fontSize: 13,
  },
  aboutValue: {
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
    textAlign: "right",
  },
});
