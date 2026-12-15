import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BarChart3, Moon, ShieldCheck, Sparkles, Sun, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Badge, Button } from '../../components/ui';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  company: z.string().trim().optional(),
});

export default function AuthPage() {
  const { login, register: registerAccount } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState('login');
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', company: '' },
  });

  const onLoginSubmit = async (values) => {
    setSubmitting(true);
    try {
      await login(values.email, values.password);
      toast.success('Welcome back to FleetPulse CRM');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const onRegisterSubmit = async (values) => {
    setSubmitting(true);
    try {
      await registerAccount(values);
      toast.success('Account created. Welcome to FleetPulse CRM.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to register account.');
    } finally {
      setSubmitting(false);
    }
  };

  const showDemoLogin =
    import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_LOGIN === 'true';

  const handleDemoFill = () => {
    setMode('login');
    loginForm.setValue('email', 'alex@fleetpulse.io', { shouldValidate: true });
    loginForm.setValue('password', 'Test@1234', { shouldValidate: true });
    toast.info('Demo credentials filled. Click Sign In to continue.');
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] grid lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-sky-700 via-sky-800 to-slate-900 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 font-bold text-lg backdrop-blur-xs">
            FP
          </div>
          <div>
            <span className="text-lg font-semibold tracking-tight">FleetPulse CRM</span>
            <p className="text-xs text-sky-200">B2B SaaS Revenue & Onboarding Platform</p>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <Badge className="bg-white/15 text-white border-white/20">
            Built for Indian B2B Fleet SaaS Teams
          </Badge>
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Close fleet deals faster, automate onboarding, and never miss a renewal.
          </h1>
          <p className="text-sky-100/90 text-base leading-relaxed">
            Built around growing telematics teams selling ₹5,000/mo GPS tracking software, unifying
            qualification, Kanban deal flow, projects, time tracking, and Gemini AI insights.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl bg-white/10 p-4 backdrop-blur-xs">
              <BarChart3 className="h-5 w-5 text-sky-300" />
              <p className="mt-2 text-sm font-semibold">Live Pipeline Clarity</p>
              <p className="mt-0.5 text-xs text-sky-100/80">
                Real-time INR stage totals, win rates, and follow-up urgency.
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-4 backdrop-blur-xs">
              <Sparkles className="h-5 w-5 text-sky-300" />
              <p className="mt-2 text-sm font-semibold">Gemini AI Synthesis</p>
              <p className="mt-0.5 text-xs text-sky-100/80">
                Instant risk scores, next best actions, and tailored outreach drafts.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-sky-200">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" /> Owner-isolated Postgres storage
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Truck className="h-4 w-4" /> End-to-end Lead to Onboarding workflow
          </span>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] font-bold text-sm">
              FP
            </div>
            <span className="font-semibold">FleetPulse CRM</span>
          </div>
          <Button variant="ghost" size="sm" onClick={toggleTheme} className="ml-auto">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
        </div>

        <div className="mx-auto w-full max-w-md space-y-6 my-8">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              {mode === 'login' ? 'Sign in to your workspace' : 'Create your FleetPulse account'}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {mode === 'login'
                ? 'Manage accounts, contacts, and inbound fleet leads.'
                : 'Start organizing your B2B sales pipeline in minutes.'}
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`rounded-lg py-2 text-sm font-medium transition-colors cursor-pointer ${mode === 'login'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`rounded-lg py-2 text-sm font-medium transition-colors cursor-pointer ${mode === 'register'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
            >
              Register
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  {...loginForm.register('email')}
                  placeholder="you@company.in"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
                {loginForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-[var(--danger)]">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  {...loginForm.register('password')}
                  placeholder="Enter your password"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
                {loginForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-[var(--danger)]">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </Button>

              {showDemoLogin && (
                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleDemoFill}
                  >
                    Try Demo Account (alex@fleetpulse.io)
                  </Button>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  {...registerForm.register('name')}
                  placeholder="Riya Sharma"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
                {registerForm.formState.errors.name && (
                  <p className="mt-1 text-xs text-[var(--danger)]">
                    {registerForm.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  {...registerForm.register('email')}
                  placeholder="name@company.in"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
                {registerForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-[var(--danger)]">
                    {registerForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Company (Optional)
                </label>
                <input
                  type="text"
                  {...registerForm.register('company')}
                  placeholder="FleetPulse India Pvt Ltd"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  {...registerForm.register('password')}
                  placeholder="Minimum 6 characters"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
                {registerForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-[var(--danger)]">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Creating account...' : 'Create Account'}
              </Button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-[var(--text-muted)]">
          FleetPulse CRM: B2B Revenue Operations Platform
        </p>
      </div>
    </div>
  );
}
