import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleAlert, Eye, EyeOff, UserPlus } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/Form";
import { getApiErrorMessage } from "../../services/api/client";
import { AuthShell } from "./AuthShell";
import { useI18n } from "../i18n/I18nContext";
import { useAuth } from "./AuthContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RegisterFieldErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const { t, isRTL } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors: RegisterFieldErrors = {};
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
      navigate("/", { replace: true });
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t("Create your account")}
      subtitle={t("Start planning 2027 with your own private, synced workspace.")}
    >
      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        {formError ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2.5 text-sm font-medium text-crimson"
          >
            <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : null}

        <div className="space-y-4">
          <FormField
            label={t("Email")}
            htmlFor="register-email"
            error={fieldErrors.email}
            required
          >
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder={t("you@example.com")}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((current) => ({
                    ...current,
                    email: undefined,
                  }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.email) || undefined}
              disabled={submitting}
            />
          </FormField>

          <FormField
            label={t("Password")}
            htmlFor="register-password"
            hint={t("Use at least 8 characters.")}
            error={fieldErrors.password}
            required
          >
            <div className="relative">
              <Input
                id="register-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder={t("Create a password")}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((current) => ({
                      ...current,
                      password: undefined,
                    }));
                  }
                }}
                className={isRTL ? "pl-11" : "pr-11"}
                aria-invalid={Boolean(fieldErrors.password) || undefined}
                disabled={submitting}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? t("Hide password") : t("Show password")}
                className={`absolute inset-y-0 ${isRTL ? "left-0 rounded-l-lg" : "right-0 rounded-r-lg"} flex w-10 items-center justify-center text-text-muted transition hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring`}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </FormField>

          <FormField
            label={t("Confirm password")}
            htmlFor="register-confirm-password"
            error={fieldErrors.confirmPassword}
            required
          >
            <div className="relative">
              <Input
                id="register-confirm-password"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder={t("Repeat your password")}
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((current) => ({
                      ...current,
                      confirmPassword: undefined,
                    }));
                  }
                }}
                className={isRTL ? "pl-11" : "pr-11"}
                aria-invalid={Boolean(fieldErrors.confirmPassword) || undefined}
                disabled={submitting}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                aria-label={
                  showConfirmPassword
                    ? t("Hide confirmed password")
                    : t("Show confirmed password")
                }
                className={`absolute inset-y-0 ${isRTL ? "left-0 rounded-l-lg" : "right-0 rounded-r-lg"} flex w-10 items-center justify-center text-text-muted transition hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring`}
              >
                {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </FormField>
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="mt-6 w-full"
        >
          {!submitting ? <UserPlus size={16} aria-hidden="true" /> : null}
          {submitting ? t("Creating account...") : t("Create account")}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-secondary">
        {t("Already have an account?")}{" "}
        <Link
          to="/login"
          className="font-semibold text-brand hover:underline"
        >
          {t("Sign in")}
        </Link>
      </p>
    </AuthShell>
  );
}
