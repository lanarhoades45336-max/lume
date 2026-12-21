"use client";

import { checkHandle, HANDLE_PROBLEM_MESSAGES } from "@lume/shared";
import { Button, FormError, Input } from "@lume/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Step = 1 | 2 | 3;
type Theme = "dark" | "light";
type HandleState = "idle" | "checking" | "available" | "taken" | "invalid" | "error";
type PermissionState = "idle" | "asking" | "granted" | "denied" | "skipped";

type HandleResponse = {
  handle: string;
  available: boolean;
  problem: string | null;
  message: string | null;
  suggestions: string[];
};

type SavedOnboarding = {
  step: Step;
  displayName: string;
  handle: string;
  email: string;
  theme: Theme;
};

const STORAGE_KEY = "lume:onboarding";
const PASSWORD_KEY = "lume:onboarding:password";
const THEME_KEY = "lume-theme";
const SPLASH_MS = 900;

function isStep(value: unknown): value is Step {
  return value === 1 || value === 2 || value === 3;
}

function readSaved(): SavedOnboarding | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedOnboarding>;
    if (!isStep(parsed.step)) return null;
    return {
      step: parsed.step,
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : "",
      handle: typeof parsed.handle === "string" ? parsed.handle : "",
      email: typeof parsed.email === "string" ? parsed.email : "",
      theme: parsed.theme === "light" ? "light" : "dark",
    };
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // A private window can deny storage; the theme still applies for this visit.
  }
}

function Splash({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const activeRef = useRef(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) {
      onDoneRef.current();
      return;
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let width = 0;
    let height = 0;
    let particles: Array<{ x: number; y: number; r: number; vx: number; vy: number; a: number }> =
      [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      particles = Array.from({ length: 46 }, (_, index) => ({
        x: (index * 97.3) % width,
        y: (index * 61.7) % height,
        r: 1.2 + ((index * 7) % 9) / 4,
        vx: 0.08 + ((index * 3) % 7) / 30,
        vy: -0.05 - ((index * 5) % 6) / 60,
        a: 0.25 + ((index * 11) % 8) / 14,
      }));
    };

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";
      for (const particle of particles) {
        if (!reduced) {
          particle.x = (particle.x + particle.vx) % width;
          particle.y = (particle.y + particle.vy + height) % height;
        }
        const pulse = 0.72 + Math.sin(time / 600 + particle.x) * 0.22;
        const gradient = context.createRadialGradient(
          particle.x,
          particle.y,
          0,
          particle.x,
          particle.y,
          particle.r * 5,
        );
        gradient.addColorStop(0, `rgba(255, 228, 190, ${particle.a * pulse})`);
        gradient.addColorStop(1, "rgba(255, 160, 90, 0)");
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.r * 5, 0, Math.PI * 2);
        context.fill();
      }
      context.globalCompositeOperation = "source-over";
      if (!activeRef.current) {
        activeRef.current = true;
        setActive(true);
      }
      if (!reduced) frame = requestAnimationFrame(draw);
    };

    resize();
    frame = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    const timer = window.setTimeout(() => onDoneRef.current(), SPLASH_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="onboarding-splash" data-onboarding="splash" role="status">
      <canvas ref={canvasRef} data-particles={active ? "active" : "idle"} />
      <div className="onboarding-splash-mark" aria-hidden="true">
        <span className="onboarding-iris" />
      </div>
      <p className="onboarding-splash-copy">Light, kept.</p>
    </div>
  );
}

export function OnboardingFlow() {
  const router = useRouter();
  const [phase, setPhase] = useState<"splash" | "flow">("splash");
  const [step, setStep] = useState<Step>(1);
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [theme, setTheme] = useState<Theme>("dark");
  const [handleState, setHandleState] = useState<HandleState>("idle");
  const [handleMessage, setHandleMessage] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [permission, setPermission] = useState<PermissionState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = readSaved();
    if (saved) {
      setDisplayName(saved.displayName);
      setHandle(saved.handle);
      setEmail(saved.email);
      setTheme(saved.theme);
      setStep(saved.step);
      try {
        setPassword(sessionStorage.getItem(PASSWORD_KEY) ?? "");
      } catch {
        setPassword("");
      }
      setPhase("flow");
      applyTheme(saved.theme);
      return;
    }
    applyTheme("dark");
    setPhase("splash");
  }, []);

  useEffect(() => {
    if (phase !== "flow") return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ step, displayName, handle, email, theme } satisfies SavedOnboarding),
      );
    } catch {
      // Storage is best effort; the flow still works without resume.
    }
  }, [phase, step, displayName, handle, email, theme]);

  useEffect(() => {
    if (phase !== "flow") return;
    try {
      // Tab-scoped so a reload resumes without writing the password to disk.
      if (password) sessionStorage.setItem(PASSWORD_KEY, password);
      else sessionStorage.removeItem(PASSWORD_KEY);
    } catch {
      // Session storage can be denied; the flow still works in this tab.
    }
  }, [phase, password]);

  useEffect(() => {
    if (step !== 1) return;
    const value = handle.trim().toLowerCase();
    if (!value) {
      setHandleState("idle");
      setHandleMessage(null);
      setSuggestions([]);
      return;
    }
    const local = checkHandle(value);
    if (!local.ok) {
      setHandleState("invalid");
      setHandleMessage(HANDLE_PROBLEM_MESSAGES[local.problem]);
      setSuggestions([]);
      return;
    }

    setHandleState("checking");
    setHandleMessage("Checking availability…");
    setSuggestions([]);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/proxy/v1/auth/handle/${encodeURIComponent(local.handle)}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("handle check failed");
        const result = (await response.json()) as HandleResponse;
        setHandleState(result.available ? "available" : "taken");
        setHandleMessage(
          result.available ? "Available" : (result.message ?? "That handle is taken."),
        );
        setSuggestions(result.suggestions ?? []);
      } catch {
        if (controller.signal.aborted) return;
        setHandleState("error");
        setHandleMessage("Could not check that handle. Try again.");
        setSuggestions([]);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [handle, step]);

  function chooseTheme(next: Theme): void {
    setTheme(next);
    applyTheme(next);
  }

  function chooseSuggestion(next: string): void {
    setHandle(next);
    setError(null);
  }

  function continueFromIdentity(): void {
    setError(null);
    if (handleState !== "available") {
      setError("Choose an available handle before continuing.");
      return;
    }
    if (!displayName.trim()) {
      setError("Add a display name.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Add an email and a password.");
      return;
    }
    if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
      setError("Use at least 10 characters, with a letter and a number.");
      return;
    }
    setStep(2);
  }

  async function finish(nextPermission: PermissionState): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          handle: handle.trim().toLowerCase(),
          displayName: displayName.trim(),
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string;
        code?: string;
      } | null;
      if (!response.ok) {
        setError(body?.message ?? "That did not work. Check your details.");
        if (body?.code === "handle_taken") {
          setStep(1);
          setHandleState("taken");
          setHandleMessage("That handle is taken.");
        }
        return;
      }
      try {
        localStorage.removeItem(STORAGE_KEY);
        sessionStorage.removeItem(PASSWORD_KEY);
        sessionStorage.setItem("lume:welcome", nextPermission);
      } catch {
        // A successful account still enters the feed without the toast.
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("The server is unreachable.");
    } finally {
      setBusy(false);
    }
  }

  async function allowCamera(): Promise<void> {
    setPermission("asking");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera unavailable");
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      for (const track of stream.getTracks()) track.stop();
      setPermission("granted");
      await finish("granted");
    } catch {
      setPermission("denied");
      await finish("denied");
    }
  }

  if (phase === "splash") return <Splash onDone={() => setPhase("flow")} />;

  return (
    <div className="onboarding">
      <div className="onboarding-glow" aria-hidden="true" />
      <div className="onboarding-shell">
        <header className="onboarding-head">
          <Link href="/" className="brand" aria-label="Lume home">
            <span className="brand-mark" />
            Lume
          </Link>
          <Link className="onboarding-signin" href="/login">
            Sign in
          </Link>
        </header>

        <ol className="onboarding-progress" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((value) => (
            <li
              key={value}
              data-step-indicator={value}
              data-current={value === step}
              aria-current={value === step ? "step" : undefined}
            />
          ))}
        </ol>

        <section
          className="onboarding-card"
          data-onboarding-step={step}
          aria-labelledby={`onboarding-title-${step}`}
        >
          {step === 1 ? (
            <>
              <div className="onboarding-copy">
                <p className="page-kicker">Step one</p>
                <h1 id="onboarding-title-1">Make a name for your light.</h1>
                <p className="muted">
                  This is how people find you. You can keep it simple. You can change it later.
                </p>
              </div>
              <div className="form">
                <Input
                  label="Display name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  autoComplete="name"
                  maxLength={60}
                  required
                />
                <Input
                  label="Handle"
                  value={handle}
                  onChange={(event) =>
                    setHandle(event.target.value.toLowerCase().replace(/^@+/, ""))
                  }
                  autoComplete="username"
                  maxLength={24}
                  hint="3–24 characters: lowercase letters, numbers, underscore."
                  required
                />
                <div className="onboarding-handle" data-handle-state={handleState} role="status">
                  {handleState === "available" ? <span aria-hidden="true">✓</span> : null}
                  {handleState === "checking" ? <span className="onboarding-pulse" /> : null}
                  <span>{handleMessage ?? "Pick a handle people can remember."}</span>
                </div>
                {suggestions.length > 0 ? (
                  <fieldset className="onboarding-suggestions" aria-label="Handle suggestions">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="chip"
                        data-suggestion={suggestion}
                        onClick={() => chooseSuggestion(suggestion)}
                      >
                        @{suggestion}
                      </button>
                    ))}
                  </fieldset>
                ) : null}
                <Input
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
                <Input
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={10}
                  hint="At least 10 characters, with a letter and a number."
                  required
                />
              </div>
              {error ? <FormError>{error}</FormError> : null}
              <div className="onboarding-actions">
                <Button onClick={continueFromIdentity} fullWidth>
                  Continue
                </Button>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <div className="onboarding-copy">
                <p className="page-kicker">Step two</p>
                <h1 id="onboarding-title-2">A quieter feed.</h1>
                <p className="muted">
                  Photographs and short films, in the order people shared them. No algorithm. No
                  autoplay noise.
                </p>
              </div>
              <fieldset className="onboarding-themes" aria-label="Choose a theme">
                {(["dark", "light"] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className="onboarding-theme"
                    data-theme-choice={choice}
                    aria-pressed={theme === choice}
                    onClick={() => chooseTheme(choice)}
                  >
                    <span className="onboarding-swatch" data-swatch={choice} aria-hidden="true" />
                    <strong>{choice === "dark" ? "Dark" : "Light"}</strong>
                    <span>{choice === "dark" ? "For late looking." : "For daylight."}</span>
                  </button>
                ))}
              </fieldset>
              <div className="onboarding-actions onboarding-actions-split">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button onClick={() => setStep(3)}>Continue</Button>
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <div className="onboarding-copy">
                <p className="page-kicker">Step three</p>
                <h1 id="onboarding-title-3">A camera, when you want it.</h1>
                <p className="muted">
                  Lume only asks for the camera when you choose to make something. Your browser will
                  ask next. You can say no and still look around.
                </p>
              </div>
              <div className="onboarding-permission" data-permission="camera">
                <span className="onboarding-permission-icon" aria-hidden="true">
                  ◉
                </span>
                <div>
                  <strong>Camera access</strong>
                  <p className="muted">
                    Used for photos and short films. Nothing is recorded until you press record.
                  </p>
                  <span data-permission-state={permission}>
                    {permission === "idle"
                      ? "Not requested yet"
                      : permission === "asking"
                        ? "Waiting for your browser…"
                        : permission === "granted"
                          ? "Camera ready"
                          : permission === "denied"
                            ? "Camera stays off. You can change this in settings."
                            : "You can add it later in settings."}
                  </span>
                </div>
              </div>
              {error ? <FormError>{error}</FormError> : null}
              <div className="onboarding-actions onboarding-actions-split">
                <Button variant="ghost" onClick={() => setStep(2)} disabled={busy}>
                  Back
                </Button>
                <div className="onboarding-actions-stack">
                  <Button onClick={allowCamera} loading={busy || permission === "asking"}>
                    Allow camera
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setPermission("skipped");
                      void finish("skipped");
                    }}
                    disabled={busy}
                  >
                    Not now
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </section>

        <p className="onboarding-foot muted">
          Already here? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
