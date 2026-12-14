# Onboarding stepper (pasted from 21st.dev)

**What the owner said:** For reviews

**What it became in Spot Me:** Became the 4-step partner review sheet (`js/reviews.js`, `#reviewSheet`). The owner pasted it twice ("Same with this…", then "For reviews").

The app is vanilla JS with no React, shadcn, Tailwind or TypeScript, so it was ported, not installed. The original prompt and code follow, word for word, for reference.

---

You are given a task to integrate an existing React component in the codebase

The codebase should support:
- shadcn project structure  
- Tailwind CSS
- Typescript

If it doesn't, provide instructions on how to setup project via shadcn CLI, install Tailwind or Typescript.

Determine the default path for components and styles. 
If default path for components is not /components/ui, provide instructions on why it's important to create this folder
Copy-paste this component to /components/ui folder:
```tsx
onboarding-stepper.tsx
"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useAnimate, type Variants } from "framer-motion";
import { ArrowLeft, ArrowRight, AtSign, Check, Globe, Loader2, Plus, RotateCcw, User, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface OnboardingInvite {
  email: string;
  avatar: string;
}

export interface OnboardingStepperProps {
  steps?: [string, string, string, string];
  defaultInvites?: OnboardingInvite[];
  onFinish?: (data: { name: string; email: string; workspace: string; size: string; invites: string[] }) => void;
  className?: string;
}

const DEFAULT_INVITES: OnboardingInvite[] = [
  { email: "noah@northwind.co", avatar: "https://cdn.21st.dev/assets/mirror/51/511e8a28ad384d1692e249771c5da88414ce778aec74ea21451d519db92e0038.jpg" },
  { email: "ava@northwind.co", avatar: "https://cdn.21st.dev/assets/mirror/c0/c0343948e45281027b004b3ffe9dcff420da60fd519ffc5fb07aa3234748c0af.jpg" },
];

const SIZES = ["Just me", "2–10", "11–50", "50+"];

const slide: Variants = {
  enter: (dir: number) => ({ x: dir * 56, opacity: 0, filter: "blur(2px)" }),
  center: { x: 0, opacity: 1, filter: "blur(0px)" },
  exit: (dir: number) => ({ x: dir * -56, opacity: 0, filter: "blur(2px)" }),
};

function Field({
  label,
  icon,
  error,
  shake,
  children,
}: {
  label: string;
  icon: ReactNode;
  error?: string;
  shake: number;
  children: ReactNode;
}) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();

  useEffect(() => {
    if (error && scope.current) animate(scope.current, { x: [0, -6, 6, -3, 3, 0] }, { duration: 0.36 });
  }, [shake]);

  return (
    <label className="block">
      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      <span
        ref={scope}
        className={cn(
          "mt-1 flex items-center gap-2 rounded-xl border bg-white px-3 transition-shadow focus-within:ring-4",
          "dark:bg-zinc-950/40",
          error
            ? "border-rose-300 focus-within:ring-rose-100 dark:border-rose-500/50 dark:focus-within:ring-rose-500/10"
            : "border-zinc-200 focus-within:border-zinc-300 focus-within:ring-zinc-100 dark:border-zinc-700 dark:focus-within:border-zinc-600 dark:focus-within:ring-zinc-800",
        )}
      >
        <span className="text-zinc-400 dark:text-zinc-500">{icon}</span>
        {children}
      </span>
      <AnimatePresence initial={false}>
        {error && (
          <motion.span
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="block overflow-hidden pt-1 text-[11px] text-rose-500 dark:text-rose-400"
          >
            {error}
          </motion.span>
        )}
      </AnimatePresence>
    </label>
  );
}

const inputCls =
  "h-10 w-full min-w-0 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-600";

export function OnboardingStepper({
  steps = ["Account", "Workspace", "Invite", "Done"],
  defaultInvites = DEFAULT_INVITES,
  onFinish,
  className,
}: OnboardingStepperProps) {
  const [[step, dir], setStep] = useState<[number, number]>([0, 1]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [workspace, setWorkspace] = useState("Northwind");
  const [size, setSize] = useState(SIZES[1]);
  const [invites, setInvites] = useState(defaultInvites);
  const [draft, setDraft] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [launching, setLaunching] = useState(false);

  const last = steps.length - 1;
  const slug =
    workspace
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "your-team";
  const firstName = name.trim().split(" ")[0] || "there";

  const go = (to: number) => setStep([to, to > step ? 1 : -1]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (name.trim().length < 2) e.name = "Tell us what to call you";
      if (!/^\S+@\S+\.\S+$/.test(email)) e.email = "Enter a valid work email";
    }
    if (step === 1 && workspace.trim().length < 2) e.workspace = "Workspace needs a name";
    setErrors(e);
    setAttempt((a) => a + 1);
    return Object.keys(e).length === 0;
  };

  const next = (ev?: FormEvent) => {
    ev?.preventDefault();
    if (step >= last || !validate()) return;
    if (step === last - 1) onFinish?.({ name, email, workspace, size, invites: invites.map((i) => i.email) });
    go(step + 1);
  };

  const addInvite = () => {
    const v = draft.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(v)) {
      setErrors({ invite: "That email doesn't look right" });
      setAttempt((a) => a + 1);
      return;
    }
    if (invites.some((i) => i.email === v)) {
      setErrors({ invite: "Already on the list" });
      setAttempt((a) => a + 1);
      return;
    }
    setInvites((p) => [...p, { email: v, avatar: `https://i.pravatar.cc/80?img=${(p.length * 7 + 20) % 70}` }]);
    setDraft("");
    setErrors({});
  };

  useEffect(() => {
    if (!launching) return;
    const t = setTimeout(() => {
      setLaunching(false);
      restart();
    }, 1600);
    return () => clearTimeout(t);
  }, [launching]);

  const restart = () => {
    setName("");
    setEmail("");
    setWorkspace("Northwind");
    setSize(SIZES[1]);
    setInvites(defaultInvites);
    setErrors({});
    go(0);
  };

  const err = (k: string) => (errors[k] ? errors[k] : undefined);
  const clearErr = (k: string) =>
    setErrors((p) => {
      if (!p[k]) return p;
      const next = { ...p };
      delete next[k];
      return next;
    });

  return (
    <div
      className={cn(
        "w-full max-w-sm overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)]",
        "dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/40",
        className,
      )}
    >
      {/* Stepper */}
      <div className="border-b border-zinc-100 bg-zinc-50/60 px-5 pb-4 pt-5 dark:border-zinc-800 dark:bg-zinc-950/30">
        <ol className="flex items-start">
          {steps.map((label, i) => {
            const complete = i < step || step === last;
            const current = i === step && step !== last;
            return (
              <li key={label} className={cn("flex items-start", i < last && "flex-1")}>
                <div className="flex w-14 flex-col items-center">
                  <motion.span
                    initial={false}
                    animate={{ scale: current ? 1.08 : 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 22 }}
                    className={cn(
                      "relative grid h-7 w-7 place-items-center rounded-full border text-xs font-semibold transition-colors duration-300",
                      complete
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                        : current
                          ? "border-zinc-900 bg-white text-zinc-900 dark:border-white dark:bg-zinc-900 dark:text-white"
                          : "border-zinc-200 bg-white text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-500",
                    )}
                  >
                    {current && (
                      <motion.span
                        layoutId="onboarding-ring"
                        className="absolute -inset-1 rounded-full ring-4 ring-zinc-900/[0.06] dark:ring-white/10"
                        transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      />
                    )}
                    <AnimatePresence mode="popLayout" initial={false}>
                      {complete ? (
                        <motion.span
                          key="check"
                          initial={{ scale: 0, rotate: -45 }}
                          animate={{ scale: 1, rotate: 0 }}
                          exit={{ scale: 0 }}
                          transition={{ type: "spring", stiffness: 500, damping: 24 }}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="num"
                          initial={{ scale: 0.4, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.4, opacity: 0 }}
                          className="tabular-nums"
                        >
                          {i + 1}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.span>
                  <span
                    className={cn(
                      "mt-1.5 text-[11px] font-medium transition-colors",
                      current || complete ? "text-zinc-800 dark:text-zinc-100" : "text-zinc-400 dark:text-zinc-500",
                    )}
                  >
                    {label}
                  </span>
                </div>
                {i < last && (
                  <div className="relative mx-[-14px] mt-[13px] h-0.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <motion.div
                      className="absolute inset-y-0 left-0 rounded-full bg-zinc-900 dark:bg-white"
                      initial={false}
                      animate={{ width: i < step ? "100%" : "0%" }}
                      transition={{ duration: 0.45, ease: [0.65, 0, 0.35, 1], delay: i < step ? 0 : 0.05 }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Panels */}
      <form onSubmit={next} noValidate>
        <div className="relative h-[280px] overflow-hidden">
          <AnimatePresence initial={false} custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="absolute inset-0 px-5 pt-5"
            >
              {step === 0 && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Create your account</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">It takes less than a minute.</p>
                  </div>
                  <Field label="Full name" icon={<User className="h-4 w-4" />} error={err("name")} shake={attempt}>
                    <input
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearErr("name");
                      }}
                      placeholder="Mia Chen"
                      autoComplete="name"
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Work email" icon={<AtSign className="h-4 w-4" />} error={err("email")} shake={attempt}>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearErr("email");
                      }}
                      placeholder="mia@northwind.co"
                      autoComplete="email"
                      className={inputCls}
                    />
                  </Field>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Name your workspace</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">You can change this later in settings.</p>
                  </div>
                  <Field label="Workspace" icon={<Globe className="h-4 w-4" />} error={err("workspace")} shake={attempt}>
                    <input
                      autoFocus
                      value={workspace}
                      onChange={(e) => {
                        setWorkspace(e.target.value);
                        clearErr("workspace");
                      }}
                      placeholder="Northwind"
                      className={inputCls}
                    />
                  </Field>
                  <p className="-mt-1 truncate text-[11px] text-zinc-400 dark:text-zinc-500">
                    teamspace.so/<span className="font-medium text-zinc-600 dark:text-zinc-300">{slug}</span>
                  </p>
                  <div>
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Team size</span>
                    <div role="radiogroup" aria-label="Team size" className="mt-1 grid grid-cols-4 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
                      {SIZES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          role="radio"
                          aria-checked={size === s}
                          onClick={() => setSize(s)}
                          className="relative rounded-lg py-1.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:focus-visible:ring-white/30"
                        >
                          {size === s && (
                            <motion.span
                              layoutId="onboarding-size"
                              className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-zinc-700"
                              transition={{ type: "spring", stiffness: 500, damping: 35 }}
                            />
                          )}
                          <span
                            className={cn(
                              "relative",
                              size === s ? "text-zinc-900 dark:text-white" : "text-zinc-500 dark:text-zinc-400",
                            )}
                          >
                            {s}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Invite your team</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Teammates get an email to join {workspace || "your workspace"}.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="flex-1">
                      <Field label="Email address" icon={<AtSign className="h-4 w-4" />} error={err("invite")} shake={attempt}>
                        <input
                          autoFocus
                          type="email"
                          value={draft}
                          onChange={(e) => {
                            setDraft(e.target.value);
                            clearErr("invite");
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addInvite();
                            }
                          }}
                          placeholder="teammate@northwind.co"
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    <button
                      type="button"
                      onClick={addInvite}
                      aria-label="Add invite"
                      className="mt-[22px] grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl border border-zinc-200 text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-white/30"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <ul className="max-h-[92px] space-y-1 overflow-y-auto">
                    <AnimatePresence initial={false}>
                      {invites.map((inv) => (
                        <motion.li
                          key={inv.email}
                          layout
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 16 }}
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="flex items-center gap-2.5 rounded-xl border border-zinc-100 py-1 pl-1 pr-1.5 dark:border-zinc-800"
                        >
                          <img src={inv.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                          <span className="min-w-0 flex-1 truncate text-xs text-zinc-700 dark:text-zinc-300">{inv.email}</span>
                          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                            Member
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${inv.email}`}
                            onClick={() => setInvites((p) => p.filter((x) => x.email !== inv.email))}
                            className="grid h-5 w-5 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 dark:focus-visible:ring-white/30"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </div>
              )}

              {step === last && (
                <div className="flex h-full flex-col items-center pt-1 text-center">
                  <div className="relative">
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: [0.6, 1.6], opacity: [0.5, 0] }}
                      transition={{ duration: 1.1, ease: "easeOut", delay: 0.15 }}
                      className="absolute inset-0 rounded-full bg-emerald-400/40"
                    />
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 300, damping: 16, delay: 0.1 }}
                      className="relative grid h-14 w-14 place-items-center rounded-full bg-emerald-500 text-white shadow-[0_8px_24px_-6px_rgba(16,185,129,0.6)] dark:bg-emerald-400 dark:text-zinc-900"
                    >
                      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none">
                        <motion.path
                          d="M5 12.5l4.5 4.5L19 7.5"
                          stroke="currentColor"
                          strokeWidth={2.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={20}
                          initial={{ strokeDashoffset: 20 }}
                          animate={{ strokeDashoffset: 0 }}
                          transition={{ duration: 0.45, delay: 0.35, ease: "easeOut" }}
                        />
                      </svg>
                    </motion.span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                    You're all set, {firstName}
                  </h3>
                  <p className="mt-1 max-w-[260px] text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">{workspace || "Your workspace"}</span> is ready
                    {invites.length > 0 ? ` and ${invites.length} invite${invites.length > 1 ? "s are" : " is"} on the way.` : "."}
                  </p>
                  {invites.length > 0 && (
                    <div className="mt-3 flex -space-x-2">
                      {invites.slice(0, 5).map((inv, i) => (
                        <motion.img
                          key={inv.email}
                          src={inv.avatar}
                          alt=""
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.45 + i * 0.06 }}
                          className="h-7 w-7 rounded-full object-cover ring-2 ring-white dark:ring-zinc-900"
                        />
                      ))}
                    </div>
                  )}
                  <div className="mt-auto flex w-full gap-2 pb-5">
                    <button
                      type="button"
                      onClick={restart}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:focus-visible:ring-white/30"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restart
                    </button>
                    <button
                      type="button"
                      onClick={() => setLaunching(true)}
                      disabled={launching}
                      aria-live="polite"
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/30 focus-visible:ring-offset-2 disabled:opacity-80 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:focus-visible:ring-offset-zinc-900"
                    >
                      {launching ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Opening {workspace || "workspace"}…
                        </>
                      ) : (
                        <>
                          Open workspace <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {step < last && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setErrors({});
                    go(step - 1);
                  }}
                  disabled={step === 0}
                  className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 disabled:pointer-events-none disabled:opacity-0 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:focus-visible:ring-white/30"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <div className="flex items-center gap-3">
                  {step === 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setInvites([]);
                        onFinish?.({ name, email, workspace, size, invites: [] });
                        go(last);
                      }}
                      className="rounded-lg px-1 text-xs text-zinc-400 transition-colors hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:text-zinc-500 dark:hover:text-zinc-200 dark:focus-visible:ring-white/30"
                    >
                      Skip
                    </button>
                  )}
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    className="group flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/30 focus-visible:ring-offset-2 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:focus-visible:ring-offset-zinc-900"
                  >
                    {step === last - 1 ? "Finish" : "Continue"}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </div>
  );
}

export default OnboardingStepper;


demo.tsx
import { OnboardingStepper } from "@/components/ui/onboarding-stepper";

export default function OnboardingStepperDemo() {
  return <OnboardingStepper />;
}

```

Install NPM dependencies:
```bash
lucide-react, framer-motion
```

Implementation Guidelines
 1. Analyze the component structure and identify all required dependencies
 2. Review the component's argumens and state
 3. Identify any required context providers or hooks and install them
 4. Questions to Ask
 - What data/props will be passed to this component?
 - Are there any specific state management requirements?
 - Are there any required assets (images, icons, etc.)?
 - What is the expected responsive behavior?
 - What is the best place to use this component in the app?

Steps to integrate
 0. Copy paste all the code above in the correct directories
 1. Install external dependencies
 2. Fill image assets with Unsplash stock images you know exist
 3. Use lucide-react icons for svgs or logos if component requires them

