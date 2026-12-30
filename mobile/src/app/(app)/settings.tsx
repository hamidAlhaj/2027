import { useState } from "react";
import {
  Alert,
  Linking,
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
import { useI18n } from "../../features/i18n/I18nContext";
import { formatDateOnly } from "../../lib/dates";
import { API_BASE_URL, getApiErrorMessage } from "../../services/api/client";
import { queryKeys } from "../../services/api/queryKeys";
import { getSettings, updateSettings } from "../../services/api/settings";
import { useAppTheme } from "../../theme/ThemeContext";
import type { Language, ThemePreference } from "../../types/api";

function getAndroidApkUrl(): string | null {
  const value = process.env.EXPO_PUBLIC_ANDROID_APK_URL?.trim();
  if (!value) return null;

  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.pathname.toLowerCase().endsWith(".apk")
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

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

const LANGUAGE_OPTIONS: Array<{
  value: Language;
  label: string;
  description: string;
}> = [
  {
    value: "en",
    label: "English",
    description: "Left-to-right layout",
  },
  {
    value: "ar",
    label: "العربية",
    description: "Right-to-left layout",
  },
];

export default function SettingsScreen() {
  const { user, logout } = useAuth();
  const { theme, colors, setTheme } = useAppTheme();
  const { language, setLanguage, t } = useI18n();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const androidApkUrl = getAndroidApkUrl();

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
      Alert.alert(t("Unable to update theme"), getApiErrorMessage(error));
    },
  });

  const languageMutation = useMutation({
    mutationFn: (nextLanguage: Language) =>
      updateSettings({ language: nextLanguage }),
    onSuccess: async (saved, nextLanguage) => {
      queryClient.setQueryData(queryKeys.settings, saved);
      await setLanguage(nextLanguage, { persist: true, reload: true });
    },
    onError: (error) =>
      Alert.alert(t("Unable to update language"), getApiErrorMessage(error)),
  });

  const handleSelectTheme = (nextTheme: ThemePreference) => {
    if (nextTheme === theme || themeMutation.isPending) return;

    const previousTheme = theme;
    setTheme(nextTheme);
    themeMutation.mutate({ nextTheme, previousTheme });
  };

  const handleSelectLanguage = (nextLanguage: Language) => {
    if (nextLanguage === language || languageMutation.isPending) return;

    languageMutation.mutate(nextLanguage);
  };

  const handleSignOut = () => {
    Alert.alert(
      t("Sign out"),
      t("You will need to sign in again to access your planner on this device."),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Sign out"),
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
      <StackHeader title={t("Settings")} subtitle={t("Account and appearance")} />

      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Account")}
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
                  {user?.email ?? t("Signed in")}
                </Text>
                <Text
                  style={[styles.accountMeta, { color: colors.textSecondary }]}
                >
                  {user?.createdAt
                    ? `${t("Member since")} ${formatDateOnly(user.createdAt)}`
                    : t("Private planner account")}
                </Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text style={[styles.noteText, { color: colors.textSecondary }]}>
              {t(
                "Your goals, tasks, calendar, time entries and settings are private to this account and stay in sync with the web planner.",
              )}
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
            {t("Appearance")}
          </Text>
          <Card style={styles.card}>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              {t(
                "Choose how 2027 Planner looks on this device. Your preference is saved to your account.",
              )}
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
                  accessibilityLabel={`${t(option.label)} ${t("theme")}`}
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
                      {t(option.label)}
                    </Text>
                    <Text
                      style={[
                        styles.themeDescription,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {t(option.description)}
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
                {t("Saving theme preference...")}
              </Text>
            ) : settingsQuery.isError ? (
              <Text style={[styles.errorText, { color: colors.crimson }]}>
                {t("Could not load saved settings")}:{" "}
                {getApiErrorMessage(settingsQuery.error)}
              </Text>
            ) : null}
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Language")}
          </Text>
          <Card style={styles.card}>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              {t(
                "Choose your preferred language. Arabic switches the layout to right-to-left.",
              )}
            </Text>

            {LANGUAGE_OPTIONS.map((option) => {
              const selected = language === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => handleSelectLanguage(option.value)}
                  disabled={languageMutation.isPending}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={t(option.label)}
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
                      { backgroundColor: colors.surface },
                    ]}
                  >
                    <Ionicons
                      name="language-outline"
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
                      {t(option.label)}
                    </Text>
                    <Text
                      style={[
                        styles.themeDescription,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {t(option.description)}
                    </Text>
                  </View>
                  <Ionicons
                    name={selected ? "checkmark-circle" : "ellipse-outline"}
                    size={22}
                    color={selected ? colors.brand : colors.textMuted}
                  />
                </Pressable>
              );
            })}

            {languageMutation.isPending ? (
              <Text style={[styles.savingText, { color: colors.textMuted }]}>
                {t("Saving language preference...")}
              </Text>
            ) : null}
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("About")}
          </Text>
          <Card style={styles.card}>
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>
                {t("App version")}
              </Text>
              <Text style={[styles.aboutValue, { color: colors.textPrimary }]}>
                1.0.0
              </Text>
            </View>
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>
                {t("Planner year")}
              </Text>
              <Text style={[styles.aboutValue, { color: colors.textPrimary }]}>
                {settingsQuery.data?.year ?? 2027}
              </Text>
            </View>
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: colors.textSecondary }]}>
                {t("API")}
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

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Developer & Contact")}
          </Text>
          <Card style={styles.card}>
            <Text style={[styles.accountEmail, { color: colors.textPrimary }]}>Hamid Alhaj</Text>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              Full-Stack Developer
            </Text>
            {[
              { label: "Email", value: "hamid2alden2alhaj@gmail.com", url: "mailto:hamid2alden2alhaj@gmail.com", icon: "mail-outline" as const },
              { label: "Phone / WhatsApp", value: "+963 937 990 517", url: "https://wa.me/963937990517", icon: "logo-whatsapp" as const },
              { label: "GitHub", value: "github.com/hamidAlhaj", url: "https://github.com/hamidAlhaj", icon: "logo-github" as const },
              { label: "LinkedIn", value: "LinkedIn profile", url: "https://www.linkedin.com/in/hamid-al-haj-63437b410/", icon: "logo-linkedin" as const },
              { label: "X", value: "@HamidAlhaj_JS", url: "https://x.com/HamidAlhaj_JS", icon: "at-outline" as const },
              { label: "Portfolio", value: "hamid-portfolio-11.onrender.com", url: "https://hamid-portfolio-11.onrender.com", icon: "globe-outline" as const },
            ].map((item) => (
              <Pressable
                key={item.label}
                onPress={() => void Linking.openURL(item.url)}
                accessibilityRole="link"
                style={styles.contactRow}
              >
                <Ionicons name={item.icon} size={18} color={colors.brand} />
                <View style={styles.themeText}>
                  <Text style={[styles.themeLabel, { color: colors.textPrimary }]}>{t(item.label)}</Text>
                  <Text style={[styles.themeDescription, { color: colors.textSecondary }]}>{item.value}</Text>
                </View>
                <Ionicons name="open-outline" size={16} color={colors.textMuted} />
              </Pressable>
            ))}
            {androidApkUrl ? (
              <Button
                label="Download Android APK"
                onPress={() => void Linking.openURL(androidApkUrl)}
                icon={<Ionicons name="download-outline" size={18} color={colors.onBrand} />}
              />
            ) : (
              <Text style={[styles.helperText, { color: colors.textMuted }]}>
                {t("Android download will appear here when the APK release is available.")}
              </Text>
            )}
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
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  aboutValue: {
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
    textAlign: "right",
  },
});
