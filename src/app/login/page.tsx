'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Smartphone,
  User,
} from 'lucide-react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

// Corporate light login screen restricted to ADMIN and MANAGER roles
export default function LoginPage() {
  const { login, isLoading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setErrorMessage('Please enter both username and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedUser, password);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 403) {
          setErrorMessage(
            'Access denied. MPO accounts can only log in from the mobile app.',
          );
        } else if (error.status === 401) {
          setErrorMessage('Invalid username or password. Please try again.');
        } else {
          setErrorMessage(error.message);
        }
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('An unexpected error occurred during sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          <span>Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="w-full max-w-[420px]">
        {/* Brand Header */}
        <div className="mb-7 flex flex-col items-center text-center">
          <Image
            src="/web-app-manifest-192x192.png"
            alt="PharmaDCR Logo"
            width={52}
            height={52}
            className="mb-3 h-[52px] w-[52px] rounded-xl shadow-sm"
            priority
          />
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            PharmaDCR Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Admin &amp; Manager Operations Console
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="mb-5 border-b border-slate-200 pb-4">
            <h2 className="text-base font-semibold text-slate-900">Sign in</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Authorized Admin &amp; Manager accounts only
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
              >
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                  placeholder="Enter your username"
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in to Portal</span>
              )}
            </button>
          </form>
        </div>

        {/* Android App Download Section */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-white px-5 py-4 text-center shadow-sm">
          <p className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600">
            <Smartphone className="h-3.5 w-3.5 text-slate-500" />
            <span>Field MPO? Use the PharmaDCR Android App</span>
          </p>
          <div className="mt-3 flex flex-col items-center gap-2">
            <a
              href="https://github.com/rafee-rawshony/pharmadcr-app/releases/download/v1.0.0/PharmaDCR-v1.0.apk"
              download
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-100/80 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <Download className="h-4 w-4 text-blue-600" />
              <span>Download Android App (APK)</span>
            </a>
            <a
              href="https://github.com/rafee-rawshony/pharmadcr-app/releases/tag/v1.0.0"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-blue-600 hover:underline"
            >
              <span>Release v1.0.0</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
