import { Buildings, CheckCircle, LockKey, ShieldWarning, SignOut, SpinnerGap } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';

export function AuthGate() {
  const { accessState, authError, firebaseUser, signInWithGoogle, claimOwnerAccess, logout } = useAuth();

  if (accessState === 'loading') {
    return (
      <div className="min-h-[100svh] flex items-center justify-center p-6">
        <div className="wll-surface rounded-2xl p-8 max-w-md w-full text-center space-y-3">
          <SpinnerGap size={32} className="mx-auto animate-spin text-blue-600" aria-hidden="true" />
          <h1 className="text-lg font-semibold">Checking access permissions</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Verifying your Google account with WebLaunch Labs workspace security.
          </p>
        </div>
      </div>
    );
  }

  if (accessState === 'config_error') {
    return (
      <div className="min-h-[100svh] flex items-center justify-center p-6">
        <div className="wll-surface rounded-2xl p-8 max-w-lg w-full space-y-4">
          <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
            <ShieldWarning size={28} weight="fill" aria-hidden="true" />
            <h1 className="text-xl font-bold">Firebase configuration required</h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Please add your Firebase Web SDK keys to <code className="font-mono">.env.local</code> before
            launching WebLaunch Labs – Business Control Center.
          </p>
        </div>
      </div>
    );
  }

  if (accessState === 'claim_owner') {
    return (
      <div className="min-h-[100svh] flex items-center justify-center p-6">
        <div className="wll-surface rounded-2xl p-8 max-w-md w-full space-y-5">
          <div className="h-12 w-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <CheckCircle size={28} weight="duotone" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold">Claim Owner Access</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No owner is registered yet for this workspace. Make{' '}
              <strong className="font-mono">{firebaseUser?.email}</strong> the Owner, or sign out to pick
              a different Google email.
            </p>
          </div>
          {authError && (
            <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
              {authError}
            </div>
          )}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={claimOwnerAccess}
              className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2.5 text-sm transition-colors"
            >
              Set {firebaseUser?.email} as Owner &amp; Enter
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 font-medium px-4 py-2.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <SignOut size={16} aria-hidden="true" />
              Choose a different Google account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessState === 'rules_missing') {
    return (
      <div className="min-h-[100svh] flex items-center justify-center p-6">
        <div className="wll-surface rounded-2xl p-8 max-w-lg w-full space-y-4">
          <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
            <ShieldWarning size={28} weight="fill" aria-hidden="true" />
            <h1 className="text-xl font-bold">Publish Firebase Rules Once</h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Signed in as <strong className="font-mono">{firebaseUser?.email}</strong>, but your live
            Firestore database does not have the updated <code className="font-mono">firestore.rules</code>{' '}
            published yet.
          </p>
          <div className="rounded-xl wll-subtle p-3.5 text-xs font-mono space-y-1 overflow-x-auto">
            <p>npx -y firebase-tools@latest login --reauth</p>
            <p>npx -y firebase-tools@latest deploy --only firestore --project concise-rhino-bdrm3</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            <SignOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (accessState === 'not_invited' || accessState === 'deactivated' || accessState === 'unverified') {
    return (
      <div className="min-h-[100svh] flex items-center justify-center p-6">
        <div className="wll-surface rounded-2xl p-8 max-w-md w-full space-y-5">
          <div className="h-12 w-12 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
            <LockKey size={26} weight="duotone" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold">
              {accessState === 'deactivated'
                ? 'Account deactivated'
                : accessState === 'unverified'
                ? 'Verified Google email required'
                : 'Access not authorized'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {accessState === 'deactivated'
                ? 'Your WebLaunch Labs account has been deactivated by the owner.'
                : accessState === 'unverified'
                ? 'Your Google account email is not marked verified.'
                : `The Google account "${firebaseUser?.email}" has not been added to the WebLaunch Labs team list yet.`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              Ask the workspace owner to add this Gmail address under <strong>Employees</strong> before
              signing in.
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium px-4 py-2.5 text-sm hover:opacity-90 transition-opacity"
          >
            <SignOut size={18} aria-hidden="true" />
            Sign out and switch Google account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100svh] grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-slate-100 p-12 border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
            <Buildings size={22} weight="bold" aria-hidden="true" />
          </div>
          <div>
            <p className="font-bold tracking-tight text-base">WebLaunch Labs</p>
            <p className="text-xs text-slate-400">Business Control Center</p>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h1 className="text-3xl font-bold tracking-tight leading-tight text-white">
            Central operations for leads, calls, client websites, domains, and incentives.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Built for Mayank Sen and the WebLaunch Labs outreach &amp; delivery team. Import Excel lead
            sheets without duplicates, call directly from mobile, manage website checklists, and keep
            every follow-up and domain renewal on schedule.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-300">
            <div className="rounded-xl border border-slate-800 bg-slate-800/40 p-3.5">
              <p className="font-semibold text-white">Smart Excel Deduplication</p>
              <p className="text-slate-400 mt-1">Normalizes +91 and blocks duplicate numbers.</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-800/40 p-3.5">
              <p className="font-semibold text-white">Flexible Access Control</p>
              <p className="text-slate-400 mt-1">You decide which Gmail accounts can enter.</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          WebLaunch Labs · https://weblaunchlabs.com/ · Internal Team Portal
        </p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="wll-surface rounded-2xl p-7 sm:p-9 max-w-md w-full space-y-6 shadow-sm">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <Buildings size={22} weight="bold" aria-hidden="true" />
            </div>
            <div>
              <p className="font-bold tracking-tight text-base">WebLaunch Labs</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Business Control Center</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight">Sign in to workspace</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Sign in with your Google account to manage WebLaunch Labs operations.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-sm text-red-700 dark:text-red-300"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="wll-touch-btn w-full inline-flex items-center justify-center gap-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-3 text-sm transition-colors active:scale-[0.99]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="rounded-xl wll-subtle p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-100">Access policy</p>
            <p>
              First sign-in can claim Owner access with any Google email you choose. After that, the
              owner decides which Gmail accounts can join under Employees.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
