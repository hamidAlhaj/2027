import type { ReactNode } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useI18n } from "../../features/i18n/I18nContext";
import { IS_API_URL_CONFIGURED } from "../../services/api/client";
import { useAppTheme } from "../../theme/ThemeContext";

const appIcon = require("../../../assets/icon.png");

export function AuthScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  const { t, language, setLanguage } = useI18n();

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brand}>
            <Image
              source={appIcon}
              style={[styles.logo, { borderColor: colors.border }]}
              accessibilityLabel={t("2027 Map logo")}
            />
            <View>
              <Text style={[styles.brandTitle, { color: colors.textPrimary }]}>
                {t("2027 Map")}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => void setLanguage(language === "en" ? "ar" : "en")}
            style={[styles.languageButton, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel={t("Switch language")}
          >
            <Text style={[styles.languageButtonText, { color: colors.textSecondary }]}>
              {language === "en" ? "العربية" : "English"}
            </Text>
          </Pressable>

          {!IS_API_URL_CONFIGURED && !__DEV__ ? (
            <View
              style={[
                styles.apiWarning,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warning,
                },
              ]}
              accessibilityRole="alert"
            >
              <Text style={[styles.apiWarningText, { color: colors.textPrimary }]}>
                {t(
                  "API URL is not configured for this production build. Set EXPO_PUBLIC_API_URL.",
                )}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t(title)}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {t(subtitle)}
            </Text>
            <View style={styles.form}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 28,
    gap: 20,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  brandSubtitle: {
    fontSize: 12,
  },
  languageButton: {
    alignSelf: "flex-end",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  languageButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
  apiWarning: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  apiWarningText: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
    textAlign: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
  },
  form: {
    marginTop: 20,
    gap: 14,
  },
});
