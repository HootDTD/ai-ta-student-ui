"use client";

import { Owl } from "@/components/owl/Owl";

export interface SignInFormProps {
  email: string;
  password: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onSignUp: () => void;
  loading: boolean;
  error: string | null;
  notice: string | null;
  /** Rendered between the brand and the notices (join page heading). */
  heading?: React.ReactNode;
  /** Rendered after the sign-up link. */
  footer?: React.ReactNode;
}

/** Presentation-only sign-in/sign-up form; all state and handlers belong to the page. */
export default function SignInForm({
  email, password, onEmailChange, onPasswordChange, onSubmit, onSignUp,
  loading, error, notice, heading, footer,
}: SignInFormProps) {
  return (
    <form onSubmit={onSubmit} className="entry__form">
      {heading}
      {error && <div className="notice" data-tone="danger" role="alert">{error}</div>}
      {notice && <div className="notice" data-tone="success" role="status">{notice}</div>}
      <label className="field">
        <span className="field__label">Email</span>
        <input
          type="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          autoComplete="email"
          className="input"
        />
      </label>
      <label className="field">
        <span className="field__label">Password</span>
        <input
          type="password"
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
          autoComplete="current-password"
          className="input"
        />
      </label>
      <div className="entry__submit">
        <span className="entry__peek"><Owl pose="peek" size="md" /></span>
        <button type="submit" disabled={loading} aria-busy={loading || undefined} className="btn btn--block">
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </div>
      <button type="button" disabled={loading} onClick={onSignUp} className="link link--ui entry__signup">
        {loading ? "Working…" : "New here? Create an account"}
      </button>
      {footer}
    </form>
  );
}
