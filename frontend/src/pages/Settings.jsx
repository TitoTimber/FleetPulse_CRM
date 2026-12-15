import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, LogOut, Sparkles, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { aiService, authService } from '../lib/services';
import { formatDate } from '../lib/format';
import { Badge, Button, Skeleton } from '../components/ui';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  company: z.string().trim().max(150).optional().nullable(),
  avatar: z.string().trim().max(500).optional().nullable(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match',
    path: ['confirmPassword'],
  });

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);
  const [loadingAi, setLoadingAi] = useState(true);

  useEffect(() => {
    aiService
      .status()
      .then((res) => setAiStatus(res))
      .catch(() => setAiStatus({ configured: false, model: null }))
      .finally(() => setLoadingAi(false));
  }, []);

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      company: user?.company || '',
      avatar: user?.avatar || '',
    },
  });

  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSaveProfile = async (values) => {
    setSavingProfile(true);
    try {
      const res = await authService.updateProfile(values);
      setUser(res.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (values) => {
    setSavingPassword(true);
    try {
      await authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      passwordForm.reset();
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Manage your profile, security credentials, and workspace diagnostics.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Card */}
        <section className="fp-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="text-base font-semibold">Profile Details</h2>
          </div>

          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Email Address (Locked)
              </label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-muted)] cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Full Name
              </label>
              <input
                type="text"
                {...profileForm.register('name')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {profileForm.formState.errors.name && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {profileForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Company
              </label>
              <input
                type="text"
                {...profileForm.register('company')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Avatar URL (Optional)
              </label>
              <input
                type="text"
                {...profileForm.register('avatar')}
                placeholder="https://..."
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </Button>
          </form>
        </section>

        {/* Password Card */}
        <section className="fp-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="text-base font-semibold">Change Password</h2>
          </div>

          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Current Password
              </label>
              <input
                type="password"
                {...passwordForm.register('currentPassword')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {passwordForm.formState.errors.currentPassword && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {passwordForm.formState.errors.currentPassword.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                New Password
              </label>
              <input
                type="password"
                {...passwordForm.register('newPassword')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {passwordForm.formState.errors.newPassword && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {passwordForm.formState.errors.newPassword.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                {...passwordForm.register('confirmPassword')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {passwordForm.formState.errors.confirmPassword && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {passwordForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button type="submit" disabled={savingPassword}>
              {savingPassword ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </section>

        {/* Live AI Status Card */}
        <section className="fp-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-[var(--accent)]" />
              <h2 className="text-base font-semibold">Gemini AI Status</h2>
            </div>
            {loadingAi ? (
              <Skeleton className="h-5 w-24" />
            ) : (
              <Badge tone={aiStatus?.configured ? 'success' : 'warning'}>
                {aiStatus?.configured ? 'Configured' : 'Not Configured'}
              </Badge>
            )}
          </div>
          {loadingAi ? (
            <Skeleton className="h-4 w-48" />
          ) : (
            <div className="space-y-1 text-sm text-[var(--text-muted)]">
              <p>
                Active Model:{' '}
                <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-xs font-medium text-[var(--text-primary)]">
                  {aiStatus?.model || 'Not set'}
                </code>
              </p>
              <p className="text-xs">
                {aiStatus?.configured
                  ? 'Lead/Deal summaries, risk scoring, and email drafting are active.'
                  : 'Set GEMINI_API_KEY and GEMINI_MODEL in backend/.env to enable AI features.'}
              </p>
            </div>
          )}
        </section>

        {/* Account Card & Logout */}
        <section className="fp-card p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Workspace Account</h2>
              <Badge tone="sky">{user?.role || 'owner'}</Badge>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Signed in as <strong className="text-[var(--text-primary)]">{user?.email}</strong>
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Member since {formatDate(user?.created_at)}
            </p>
          </div>
          <div>
            <Button variant="danger" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
