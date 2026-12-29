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

interface FieldErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterScreen() {
  const { register } = useAuth();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const nextErrors: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = t("Email is required");
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = t("Enter a valid email address");
    }

    if (!password) {
      nextErrors.password = t("Password is required");
    } else if (password.length < 8) {
      nextErrors.password = t("Password must be at least 8 characters long");
    } else if (password.length > 128) {
      nextErrors.password = t("Password must be at most 128 characters long");
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = t("Please confirm your password");
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = t("Passwords do not match");
    }

    setFieldErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);

    try {
      await register(trimmedEmail, password);
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScreen
      title={t("Create your account")}
      subtitle="Start planning 2027 with your own private, synced workspace."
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
        placeholder={t("Create a password")}
        hint={t("Use at least 8 characters.")}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        secureTextEntry
        error={fieldErrors.password}
        editable={!submitting}
        required
      />

      <TextField
        label={t("Confirm password")}
        value={confirmPassword}
        onChangeText={(value) => {
          setConfirmPassword(value);
          if (fieldErrors.confirmPassword) {
            setFieldErrors((current) => ({
              ...current,
              confirmPassword: undefined,
            }));
          }
        }}
        placeholder={t("Repeat your password")}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        secureTextEntry
        error={fieldErrors.confirmPassword}
        editable={!submitting}
        required
      />

      <Button
        label={submitting ? t("Creating account...") : t("Create account")}
        onPress={() => void handleSubmit()}
        loading={submitting}
        disabled={submitting}
        icon={
          !submitting ? (
            <Ionicons
              name="person-add-outline"
              size={18}
              color={colors.onBrand}
            />
          ) : undefined
        }
        style={styles.submit}
      />

      <View style={styles.footerRow}>
        <Text style={[styles.footerText, { color: colors.textSecondary }]}>
          {t("Already have an account?")}
        </Text>
        <Pressable
          onPress={() => router.push("/login")}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel={t("Sign in")}
          hitSlop={6}
        >
          <Text style={[styles.link, { color: colors.brand }]}>{t("Sign in")}</Text>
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
