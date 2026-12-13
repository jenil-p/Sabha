"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { sanitizeRedirectPath } from "@/lib/redirect";

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { registerUser } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const rawNext = searchParams.get("next");
  const safeNext = sanitizeRedirectPath(rawNext, "/events");
  const loginHref = rawNext
    ? `/login?next=${encodeURIComponent(safeNext)}`
    : "/login";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await registerUser({ name, email, password });
      router.push(safeNext);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Could not create account. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream text-forest flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-5 py-12 md:py-20">
        <div className="w-full max-w-md rounded-[20px] border-2 border-forest/18 bg-cream-tint p-7 sm:p-9">
          <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-2">
            Account
          </span>
          <h1 className="font-display text-4xl text-forest leading-none mb-3">
            Create account
          </h1>
          <p className="text-sm text-forest/75 mb-7">
            Book live tickets across concerts, conferences, sports, and stage.
          </p>

          {errorMessage ? (
            <div
              role="alert"
              className="mb-6 rounded-[12px] border border-forest/30 bg-cream px-4 py-3 text-sm font-medium text-forest"
            >
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="register-name"
                className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
              >
                Name
              </label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Asha Rao"
                className="sabha-input"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="register-email"
                className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
              >
                Email
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="sabha-input"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="register-password"
                className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
              >
                Password
              </label>
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="sabha-input"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 w-full rounded-full bg-forest text-cream py-3.5 px-6 text-[15px] font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-6 text-sm text-forest/80 text-center">
            Already have an account?{" "}
            <Link
              href={loginHref}
              className="font-semibold text-forest underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterFormInner />
    </Suspense>
  );
}
