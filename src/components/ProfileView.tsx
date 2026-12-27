import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Loader2, LogOut, Save } from 'lucide-react';
import { Avatar } from './Avatar';
import { uploadProfilePictureToStorage } from '../lib/supabase';
import type { AppAuthUser } from '../lib/supabaseData';
import type { ChatUser } from '../lib/chatTypes';

interface ProfileViewProps {
  authUser: AppAuthUser;
  profile: ChatUser;
  authBusy: boolean;
  onSaveProfile: (updates: {
    displayName: string;
    bio: string;
    statusText: string;
    photoURL?: string;
  }) => Promise<void>;
  onSignOut: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.readAsDataURL(file);
  });
}

export function ProfileView({
  authUser,
  profile,
  authBusy,
  onSaveProfile,
  onSignOut,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [statusText, setStatusText] = useState(profile.statusText || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [photoURL, setPhotoURL] = useState<string | undefined>(profile.photoURL);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setStatusText(profile.statusText || '');
    setBio(profile.bio || '');
    setPhotoURL(profile.photoURL);
  }, [profile.id, profile.displayName, profile.statusText, profile.bio, profile.photoURL]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'err', text: 'Please select an image file.' });
      return;
    }

    setUploadingPhoto(true);
    setNotice(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await uploadProfilePictureToStorage(authUser.uid, dataUrl, file.name);
      setPhotoURL(uploaded);
      await onSaveProfile({
        displayName: displayName.trim() || profile.displayName,
        statusText: statusText.trim(),
        bio: bio.trim(),
        photoURL: uploaded,
      });
      setNotice({ type: 'ok', text: 'Profile photo updated.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not update photo.' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (!cleanName) {
      setNotice({ type: 'err', text: 'Display name is required.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await onSaveProfile({
        displayName: cleanName,
        statusText: statusText.trim(),
        bio: bio.trim(),
        photoURL,
      });
      setNotice({ type: 'ok', text: 'Profile saved.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not save profile.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-transparent">
      <div className="mx-auto max-w-xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Profile</h1>
          <p className="mt-1 text-sm text-slate-600">
            Update how your contacts see you across chats.
          </p>
        </div>

        <div className="space-y-5">
          {/* Identity & Avatar */}
          <section className="rounded-3xl border border-white/70 bg-white/88 p-6 backdrop-blur-md">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <div className="relative">
                <Avatar name={displayName || profile.displayName} src={photoURL} size="xl" />
                <label
                  aria-label="Change profile photo"
                  className="absolute -right-1 -bottom-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-teal-700 text-white shadow-xs transition hover:bg-teal-800"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handlePhotoChange(e)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-bold text-slate-900">
                  {displayName || profile.displayName}
                </h2>
                <p className="truncate text-sm text-slate-500">{authUser.email}</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700">
                  Display name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-status" className="block text-xs font-medium text-slate-700">
                  Status message
                </label>
                <input
                  id="profile-status"
                  type="text"
                  maxLength={80}
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder="Available to chat"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-bio" className="block text-xs font-medium text-slate-700">
                  About
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  maxLength={200}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="A short line about yourself"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save profile
              </button>
            </form>

            {notice && (
              <p
                role="status"
                className={`mt-4 flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  notice.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {notice.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                {notice.text}
              </p>
            )}
          </section>

          {/* Account details & Sign out */}
          <section className="rounded-3xl border border-white/70 bg-white/88 p-6 backdrop-blur-md">
            <h3 className="text-sm font-semibold text-slate-900">Account</h3>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-slate-500">Email</span>
                <span className="truncate font-medium text-slate-900">{authUser.email}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-slate-500">Verified</span>
                <span className="font-medium text-slate-900">
                  {authUser.emailVerified ? 'Yes' : 'Pending'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-slate-500">User ID</span>
                <span className="max-w-[200px] truncate font-mono text-xs text-slate-700">
                  {authUser.uid}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={authBusy}
              onClick={onSignOut}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 hover:text-red-700 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
