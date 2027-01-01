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

import { ScreenContainer } from "../../../components/layout/Screen";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { useAuth } from "../../../features/auth/AuthContext";
import { DashboardContent } from "../dashboard";
import { useI18n } from "../../../features/i18n/I18nContext";
import { formatDateOnly } from "../../../lib/dates";
import {
  API_BASE_URL,
  IS_API_URL_CONFIGURED,
  getApiErrorMessage,
} from "../../../services/api/client";
import { queryKeys } from "../../../services/api/queryKeys";
import { getSettings, updateSettings } from "../../../services/api/settings";
import { useAppTheme } from "../../../theme/ThemeContext";
import type { Language, ThemePreference } from "../../../types/api";

// Permanent GitHub Releases APK URL, with an optional validated env override.
const PERMANENT_APK_DOWNLOAD_URL =
  "https://github.com/hamidAlhaj/2027/releases/download/mobile-v1.0.0/planner-2027.apk";

function getAndroidApkUrl(): string {
  const configured = process.env.EXPO_PUBLIC_ANDROID_APK_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" && url.pathname.toLowerCase().endsWith(".apk")) {
        return url.toString();
      }
    } catch {
      // Fall back to the permanent GitHub Releases URL below.
    }
  }
  return PERMANENT_APK_DOWNLOAD_URL;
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

  const androidApkUrl = getAndroidApkUrl();

  const handleDownloadApk = () => {
    void Linking.openURL(androidApkUrl).catch(() => {
      Alert.alert(t("Unable to open download link"), androidApkUrl);
    });
  };

  const handleSignOut = () => {
    Alert.alert(
      t("Sign out"),
      t(
        "You will need to sign in again to access your planner on this device.",
      ),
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
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {t("Settings")}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {t("Account and appearance")}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!IS_API_URL_CONFIGURED && !__DEV__ ? (
          <Card
            style={[
              styles.warningCard,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
              },
            ]}
          >
            <Ionicons name="warning-outline" size={20} color={colors.warning} />
            <Text style={[styles.warningText, { color: colors.textPrimary }]}>
              {t(
                "API URL is not configured for this production build. Set EXPO_PUBLIC_API_URL.",
              )}
            </Text>
          </Card>
        ) : null}

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Dashboard")}
          </Text>
          <Text style={[styles.helperText, { color: colors.textSecondary }]}>
            {t("Summary of goals, tasks, milestones, and time")}
          </Text>
          <DashboardContent embedded />
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Account")}
          </Text>
          <Card style={styles.card}>
            <View style={styles.accountRow}>
              <View
                style={[styles.avatar, { backgroundColor: colors.brandSoft }]}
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
                "Choose how 2027 Map looks on this device. Your preference is saved to your account.",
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
                      { backgroundColor: colors.surface },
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
                    name={selected ? "checkmark-circle" : "ellipse-outline"}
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
                      {option.label}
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
            {t("Developer & Contact")}
          </Text>
          <Card style={styles.card}>
            <Text style={[styles.accountEmail, { color: colors.textPrimary }]}>
              {t("Hamid Alhaj")}
            </Text>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              {t("Full-Stack Developer")}
            </Text>
            {[
              {
                label: "Email",
                value: "hamid2alden2alhaj@gmail.com",
                url: "mailto:hamid2alden2alhaj@gmail.com",
                icon: "mail-outline" as const,
              },
              {
                label: "Phone / WhatsApp",
                value: "+963 937 990 517",
                url: "https://wa.me/963937990517",
                icon: "logo-whatsapp" as const,
              },
              {
                label: "GitHub",
                value: "github.com/hamidAlhaj",
                url: "https://github.com/hamidAlhaj",
                icon: "logo-github" as const,
              },
              {
                label: "LinkedIn",
                value: "LinkedIn profile",
                url: "https://www.linkedin.com/in/hamid-al-haj-63437b410/",
                icon: "logo-linkedin" as const,
              },
              {
                label: "X",
                value: "@HamidAlhaj_JS",
                url: "https://x.com/HamidAlhaj_JS",
                icon: "at-outline" as const,
              },
              {
                label: "Portfolio",
                value: "hamid-portfolio-11.onrender.com",
                url: "https://hamid-portfolio-11.onrender.com",
                icon: "globe-outline" as const,
              },
            ].map((item) => (
              <Pressable
                key={item.label}
                onPress={() => void Linking.openURL(item.url)}
                accessibilityRole="link"
                style={styles.contactRow}
              >
                <Ionicons name={item.icon} size={18} color={colors.brand} />
                <View style={styles.themeText}>
                  <Text style={[styles.themeLabel, { color: colors.textPrimary }]}>
                    {t(item.label)}
                  </Text>
                  <Text
                    style={[
                      styles.themeDescription,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {t(item.value)}
                  </Text>
                </View>
                <Ionicons
                  name="open-outline"
                  size={16}
                  color={colors.textMuted}
                />
              </Pressable>
            ))}
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Android app")}
          </Text>
          <Card style={styles.card}>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              {t(
                "Download the Android app (APK) and install it on your device.",
              )}
            </Text>
            <Button
              label="Download APK"
              onPress={handleDownloadApk}
              icon={
                <Ionicons
                  name="download-outline"
                  size={18}
                  color={colors.onBrand}
                />
              }
            />
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("About")}
          </Text>
          <Card style={styles.card}>
            <View style={styles.aboutRow}>
              <Text
                style={[styles.aboutLabel, { color: colors.textSecondary }]}
              >
                {t("App version")}
              </Text>
              <Text style={[styles.aboutValue, { color: colors.textPrimary }]}>
                1.0.0
              </Text>
            </View>
            <View style={styles.aboutRow}>
              <Text
                style={[styles.aboutLabel, { color: colors.textSecondary }]}
              >
                {t("Planner year")}
              </Text>
              <Text style={[styles.aboutValue, { color: colors.textPrimary }]}>
                {settingsQuery.data?.year ?? 2027}
              </Text>
            </View>
            <View style={styles.aboutRow}>
              <Text
                style={[styles.aboutLabel, { color: colors.textSecondary }]}
              >
                {t("API")}
              </Text>
              <Text
                style={[styles.aboutValue, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {API_BASE_URL || t("Not configured")}
              </Text>
            </View>
          </Card>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 18,
  },
  warningCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  navCard: {
    padding: 0,
    overflow: "hidden",
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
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
