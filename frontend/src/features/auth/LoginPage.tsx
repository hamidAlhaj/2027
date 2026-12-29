import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CircleAlert, Eye, EyeOff, LogIn } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/Form";
import { getApiErrorMessage } from "../../services/api/client";
import { AuthShell } from "./AuthShell";
import { useI18n } from "../i18n/I18nContext";
import { useAuth } from "./AuthContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { login } = useAuth();
  const { t, isRTL } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: unknown } | null)?.from;
  const redirectTo =
    typeof from === "string" && from.startsWith("/") && !from.startsWith("//")
      ? from
      : "/";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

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
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t("Welcome back")}
      subtitle={t("Sign in to access your goals, tasks, calendar and tracked time.")}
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
          <FormField label={t("Email")} htmlFor="login-email" error={fieldErrors.email} required>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder={t("you@example.com")}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((current) => ({ ...current, email: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.email) || undefined}
              disabled={submitting}
            />
          </FormField>

          <FormField
            label={t("Password")}
            htmlFor="login-password"
            error={fieldErrors.password}
            required
          >
            <div className="relative">
              <Input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder={t("Enter your password")}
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
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="mt-6 w-full"
        >
          {!submitting ? <LogIn size={16} aria-hidden="true" /> : null}
          {submitting ? t("Signing in...") : t("Sign in")}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-secondary">
        {t("New to 2027 Planner?")}{" "}
        <Link
          to="/register"
          className="font-semibold text-brand hover:underline"
        >
          {t("Create an account")}
        </Link>
      </p>
    </AuthShell>
  );
}
