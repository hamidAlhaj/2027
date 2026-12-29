import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useI18n } from "../../features/i18n/I18nContext";
import Ionicons from "@expo/vector-icons/Ionicons";

import { AuthScreen } from "../../components/layout/AuthScreen";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { useAuth } from "../../features/auth/AuthContext";
import { getApiErrorMessage } from "../../services/api/client";
import { useAppTheme } from "../../theme/ThemeContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { login } = useAuth();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const nextErrors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = t("Email is required");
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = t("Enter a valid email address");
    }

    if (!password) {
      nextErrors.password = t("Password is required");
    }

    setFieldErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);

    try {
      await login(trimmedEmail, password);
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScreen
      title={t("Welcome back")}
      subtitle="Sign in to access your goals, tasks, calendar and tracked time."
    >
      {formError ? (
        <View
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.crimsonSoft,
              borderColor: colors.crimson,
            },
          ]}
          accessibilityRole="alert"
        >
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={colors.crimson}
          />
          <Text style={[styles.errorText, { color: colors.crimson }]}>
            {formError}
          </Text>
        </View>
      ) : null}

      <TextField
        label={t("Email")}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (fieldErrors.email) {
            setFieldErrors((current) => ({ ...current, email: undefined }));
          }
        }}
        placeholder={t("you@example.com")}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        error={fieldErrors.email}
        editable={!submitting}
        required
      />

      <TextField
        label={t("Password")}
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          if (fieldErrors.password) {
            setFieldErrors((current) => ({
              ...current,
              password: undefined,
            }));
          }
        }}
        placeholder={t("Enter your password")}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        secureTextEntry
        error={fieldErrors.password}
        editable={!submitting}
        required
      />

      <Button
        label={submitting ? t("Signing in...") : t("Sign in")}
        onPress={() => void handleSubmit()}
        loading={submitting}
        disabled={submitting}
        icon={
          !submitting ? (
            <Ionicons name="log-in-outline" size={18} color={colors.onBrand} />
          ) : undefined
        }
        style={styles.submit}
      />

      <View style={styles.footerRow}>
        <Text style={[styles.footerText, { color: colors.textSecondary }]}>
          {t("New to 2027 Planner?")}
        </Text>
        <Pressable
          onPress={() => router.push("/register")}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel={t("Create an account")}
          hitSlop={6}
        >
          <Text style={[styles.link, { color: colors.brand }]}>
            {t("Create an account")}
          </Text>
        </Pressable>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  submit: {
    marginTop: 4,
  },
  footerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  footerText: {
    fontSize: 14,
  },
  link: {
    fontSize: 14,
    fontWeight: "700",
  },
});
