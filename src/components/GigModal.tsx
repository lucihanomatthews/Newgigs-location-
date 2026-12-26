import React, { useState } from 'react';
import {
  Baby,
  BookOpen,
  Briefcase,
  Hammer,
  ImagePlus,
  Leaf,
  Loader2,
  Package,
  PawPrint,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ensureSupabaseClient, uploadDocumentToStorage } from '../lib/supabase';

export const GIG_CATEGORIES: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'Yard & Garden', label: 'Yard & Garden', icon: Leaf },
  { id: 'Moving & Lifting', label: 'Moving & Lifting', icon: Package },
  { id: 'Cleaning', label: 'Cleaning', icon: Sparkles },
  { id: 'Errands & Delivery', label: 'Errands & Delivery', icon: ShoppingBag },
  { id: 'Handyman', label: 'Handyman', icon: Hammer },
  { id: 'Pet Care', label: 'Pet Care', icon: PawPrint },
  { id: 'Babysitting', label: 'Babysitting', icon: Baby },
  { id: 'Tutoring', label: 'Tutoring', icon: BookOpen },
  { id: 'Events & Serving', label: 'Events & Serving', icon: UtensilsCrossed },
  { id: 'Other', label: 'Other', icon: Briefcase },
];

export type GigPayType = 'flat' | 'hourly' | 'negotiable';
export type GigStatus = 'open' | 'filled' | 'closed';

export interface CasualGig {
  id: string;
  recordType: 'casual_gig';
  userId: string;
  title: string;
  category: string;
  payAmount: number;
  payType: GigPayType;
  location: string;
  whenText: string;
  duration: string;
  description: string;
  posterName: string;
  contact: string;
  images: string[];
  status: GigStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface GigApplication {
  id: string;
  recordType: 'gig_application';
  serviceId: string;
  serviceProviderId: string;
  clientId: string;
  gigTitle: string;
  gigPayLabel: string;
  gigLocation: string;
  applicantName: string;
  applicantContact: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt?: string;
}

export function getGigCategoryIcon(category?: string): LucideIcon {
  const match = GIG_CATEGORIES.find((c) => c.id === category);
  return match ? match.icon : Briefcase;
}

export function formatGigPay(gig: Pick<CasualGig, 'payAmount' | 'payType'>): string {
  if (gig.payType === 'negotiable' || !gig.payAmount || gig.payAmount <= 0) {
    return 'Negotiable';
  }
  const amount = Number.isInteger(gig.payAmount)
    ? gig.payAmount.toLocaleString()
    : gig.payAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return gig.payType === 'hourly' ? `${amount}/hr` : `${amount} flat`;
}

export function normalizeGigRecord(id: string, raw: Record<string, any> | null | undefined): CasualGig | null {
  if (!raw || raw.recordType !== 'casual_gig') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;

  const images = Array.isArray(raw.images)
    ? raw.images.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 4)
    : [];

  const payType: GigPayType =
    raw.payType === 'hourly' || raw.payType === 'negotiable' ? raw.payType : 'flat';
  const status: GigStatus =
    raw.status === 'filled' || raw.status === 'closed' ? raw.status : 'open';

  return {
    id,
    recordType: 'casual_gig',
    userId: String(raw.userId || raw.user_id || ''),
    title,
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : 'Other',
    payAmount: Number.isFinite(Number(raw.payAmount)) ? Math.max(0, Number(raw.payAmount)) : 0,
    payType,
    location: typeof raw.location === 'string' ? raw.location.trim() : '',
    whenText: typeof raw.whenText === 'string' ? raw.whenText.trim() : '',
    duration: typeof raw.duration === 'string' ? raw.duration.trim() : '',
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    posterName: typeof raw.posterName === 'string' && raw.posterName.trim() ? raw.posterName.trim() : 'Member',
    contact: typeof raw.contact === 'string' ? raw.contact.trim() : '',
    images,
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function normalizeApplicationRecord(
  id: string,
  raw: Record<string, any> | null | undefined
): GigApplication | null {
  if (!raw || raw.recordType !== 'gig_application') return null;
  const serviceId = String(raw.serviceId || raw.service_id || '');
  if (!serviceId) return null;

  const status: GigApplication['status'] =
    raw.status === 'accepted' || raw.status === 'declined' ? raw.status : 'pending';

  return {
    id,
    recordType: 'gig_application',
    serviceId,
    serviceProviderId: String(raw.serviceProviderId || raw.service_provider_id || ''),
    clientId: String(raw.clientId || raw.client_id || ''),
    gigTitle: typeof raw.gigTitle === 'string' ? raw.gigTitle : 'Local gig',
    gigPayLabel: typeof raw.gigPayLabel === 'string' ? raw.gigPayLabel : 'Negotiable',
    gigLocation: typeof raw.gigLocation === 'string' ? raw.gigLocation : '',
    applicantName:
      typeof raw.applicantName === 'string' && raw.applicantName.trim()
        ? raw.applicantName.trim()
        : 'Applicant',
    applicantContact: typeof raw.applicantContact === 'string' ? raw.applicantContact.trim() : '',
    message: typeof raw.message === 'string' ? raw.message.trim() : '',
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

interface GigModalProps {
  userId: string;
  defaultPosterName: string;
  defaultContact?: string;
  initialGig?: CasualGig | null;
  onSave: (payload: Omit<CasualGig, 'id'>, existingId?: string) => Promise<void>;
  onClose: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.readAsDataURL(file);
  });
}

export function GigModal({
  userId,
  defaultPosterName,
  defaultContact = '',
  initialGig,
  onSave,
  onClose,
}: GigModalProps) {
  const [title, setTitle] = useState(initialGig?.title || '');
  const [category, setCategory] = useState(initialGig?.category || GIG_CATEGORIES[0].id);
  const [payType, setPayType] = useState<GigPayType>(initialGig?.payType || 'flat');
  const [payAmount, setPayAmount] = useState(
    initialGig && initialGig.payAmount > 0 ? String(initialGig.payAmount) : ''
  );
  const [location, setLocation] = useState(initialGig?.location || '');
  const [whenText, setWhenText] = useState(initialGig?.whenText || '');
  const [duration, setDuration] = useState(initialGig?.duration || '');
  const [description, setDescription] = useState(initialGig?.description || '');
  const [posterName, setPosterName] = useState(initialGig?.posterName || defaultPosterName);
  const [contact, setContact] = useState(initialGig?.contact || defaultContact);
  const [images, setImages] = useState<Array<{ preview: string; file?: File }>>(
    (initialGig?.images || []).map((url) => ({ preview: url }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSelectImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const remaining = Math.max(0, 4 - images.length);
    if (remaining === 0) {
      setError('You can add up to 4 photos per gig.');
      return;
    }

    setError('');
    try {
      const selected = files.slice(0, remaining);
      const previews = await Promise.all(
        selected.map(async (file) => ({
          preview: await readFileAsDataUrl(file),
          file,
        }))
      );
      setImages((prev) => [...prev, ...previews].slice(0, 4));
    } catch (err: any) {
      setError(err?.message || 'Could not load image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanLocation = location.trim();
    if (!cleanTitle) {
      setError('Please enter a short title for the gig.');
      return;
    }
    if (!cleanLocation) {
      setError('Please add the neighborhood or location.');
      return;
    }

    const numericPay = payType === 'negotiable' ? 0 : Math.max(0, Number(payAmount) || 0);
    setSaving(true);
    setError('');
    try {
      await ensureSupabaseClient();
      const uploadedUrls: string[] = [];
      for (const item of images) {
        if (item.file && item.preview.startsWith('data:')) {
          const url = await uploadDocumentToStorage(
            userId,
            'market-images',
            item.preview,
            item.file.name,
            item.file.type || undefined
          );
          uploadedUrls.push(url);
        } else {
          uploadedUrls.push(item.preview);
        }
      }

      const now = new Date().toISOString();
      await onSave(
        {
          recordType: 'casual_gig',
          userId: initialGig?.userId || userId,
          title: cleanTitle,
          category,
          payAmount: numericPay,
          payType: numericPay === 0 && payType !== 'negotiable' ? 'negotiable' : payType,
          location: cleanLocation,
          whenText: whenText.trim(),
          duration: duration.trim(),
          description: description.trim(),
          posterName: posterName.trim() || defaultPosterName || 'Member',
          contact: contact.trim(),
          images: uploadedUrls,
          status: initialGig?.status || 'open',
          createdAt: initialGig?.createdAt || now,
          updatedAt: now,
        },
        initialGig?.id
      );
    } catch (err: any) {
      setError(err?.message || 'Could not save gig.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#e4e6eb] px-5 py-3.5">
          <div>
            <h2 className="text-lg font-bold text-[#1c1e21]">
              {initialGig ? 'Edit gig' : 'Post a local gig'}
            </h2>
            <p className="text-xs text-[#65676b]">
              Simple casual task people nearby can apply to.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!saving) onClose();
            }}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Title */}
          <div>
            <label htmlFor="gig-title" className="mb-1 block text-xs font-semibold text-[#65676b]">
              What do you need help with? *
            </label>
            <input
              id="gig-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Mow small backyard, Help move couch"
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            />
          </div>

          {/* Category & Location */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gig-category" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Category
              </label>
              <select
                id="gig-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              >
                {GIG_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gig-location" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Location / Neighborhood *
              </label>
              <input
                id="gig-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Downtown, Oakwood"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          {/* Pay type & Pay amount */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gig-pay-type" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Pay type
              </label>
              <select
                id="gig-pay-type"
                value={payType}
                onChange={(e) => setPayType(e.target.value as GigPayType)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              >
                <option value="flat">Flat pay</option>
                <option value="hourly">Per hour</option>
                <option value="negotiable">Negotiable</option>
              </select>
            </div>
            <div>
              <label htmlFor="gig-pay" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Amount {payType === 'hourly' ? '(per hour)' : payType === 'flat' ? '(total)' : ''}
              </label>
              <input
                id="gig-pay"
                type="number"
                min="0"
                step="0.5"
                disabled={payType === 'negotiable'}
                value={payType === 'negotiable' ? '' : payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={payType === 'negotiable' ? 'Agreed with helper' : 'e.g. 40'}
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2] disabled:bg-[#f0f2f5] disabled:text-[#65676b]"
              />
            </div>
          </div>

          {/* When & Duration */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gig-when" className="mb-1 block text-xs font-semibold text-[#65676b]">
                When
              </label>
              <input
                id="gig-when"
                type="text"
                value={whenText}
                onChange={(e) => setWhenText(e.target.value)}
                placeholder="e.g. Saturday 9am, Flexible"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
            <div>
              <label htmlFor="gig-duration" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Estimated duration
              </label>
              <input
                id="gig-duration"
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 2 hours"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="gig-desc" className="mb-1 block text-xs font-semibold text-[#65676b]">
              Task details
            </label>
            <textarea
              id="gig-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what needs to be done, tools provided, or anything helpful."
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            />
          </div>

          {/* Contact */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gig-poster" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Your name
              </label>
              <input
                id="gig-poster"
                type="text"
                value={posterName}
                onChange={(e) => setPosterName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
            <div>
              <label htmlFor="gig-contact" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Contact (phone or email)
              </label>
              <input
                id="gig-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Phone or email"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          {/* Optional Photos */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[#65676b]">
                Photos (optional, {images.length}/4)
              </label>
              {images.length < 4 && (
                <label className="cursor-pointer text-xs font-semibold text-[#1877f2] hover:underline">
                  Add photo
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleSelectImages}
                    disabled={saving}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
            {images.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {images.map((item, idx) => (
                  <div
                    key={`${idx}-${item.preview.slice(0, 20)}`}
                    className="relative aspect-square overflow-hidden rounded-lg border border-[#e4e6eb] bg-[#f0f2f5]"
                  >
                    <img
                      src={item.preview}
                      alt={`Gig photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {images.length === 0 && (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#ced0d4] bg-[#f0f2f5] py-3 text-xs font-semibold text-[#65676b] transition hover:border-[#1877f2] hover:text-[#1877f2]">
                <ImagePlus className="h-4 w-4" />
                <span>Add optional photos</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleSelectImages}
                  disabled={saving}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#e4e6eb] px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg bg-[#e4e6eb] px-4 py-2 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {initialGig ? 'Save changes' : 'Post gig'}
          </button>
        </div>
      </form>
    </div>
  );
}
