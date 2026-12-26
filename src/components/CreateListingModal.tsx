import React, { useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { ensureSupabaseClient, uploadDocumentToStorage } from '../lib/supabase';

export const LISTING_CATEGORIES = [
  'Vehicles',
  'Electronics',
  'Home & Furniture',
  'Apparel',
  'Property Rentals',
  'Tools & Garden',
  'Services',
  'Free Stuff',
  'Other',
] as const;

export const LISTING_CONDITIONS = ['New', 'Like New', 'Good', 'Fair'] as const;

export interface ListingPayload {
  title: string;
  price: number;
  priceOrReward: string;
  category: string;
  condition: string;
  location: string;
  providerName: string;
  contact: string;
  description: string;
  images: string[];
  status: 'available' | 'sold';
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface CreateListingModalProps {
  userId: string;
  defaultSellerName: string;
  defaultContact?: string;
  initialListing?: {
    id: string;
    data: Record<string, any>;
  } | null;
  onSave: (payload: ListingPayload, existingId?: string) => Promise<void>;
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

export function CreateListingModal({
  userId,
  defaultSellerName,
  defaultContact = '',
  initialListing,
  onSave,
  onClose,
}: CreateListingModalProps) {
  const existing = initialListing?.data || null;
  const existingImages = Array.isArray(existing?.images)
    ? existing.images.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 4)
    : typeof existing?.image === 'string' && existing.image.trim()
      ? [existing.image.trim()]
      : [];

  const [title, setTitle] = useState(String(existing?.title || ''));
  const [priceInput, setPriceInput] = useState(
    existing?.price !== undefined && existing?.price !== null && existing?.category !== 'Free Stuff'
      ? String(existing.price)
      : ''
  );
  const [category, setCategory] = useState(String(existing?.category || LISTING_CATEGORIES[0]));
  const [condition, setCondition] = useState(String(existing?.condition || LISTING_CONDITIONS[1]));
  const [location, setLocation] = useState(String(existing?.location || ''));
  const [sellerName, setSellerName] = useState(String(existing?.providerName || defaultSellerName));
  const [contact, setContact] = useState(String(existing?.contact || defaultContact));
  const [description, setDescription] = useState(String(existing?.description || ''));
  const [images, setImages] = useState<Array<{ preview: string; file?: File }>>(
    existingImages.map((url) => ({ preview: url }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSelectImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const remaining = Math.max(0, 4 - images.length);
    if (remaining === 0) {
      setError('You can upload up to 4 photos per listing.');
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
      setError(err?.message || 'Could not load image preview.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a listing title.');
      return;
    }

    const isFree = category === 'Free Stuff';
    const numericPrice = isFree ? 0 : Math.max(0, Number(priceInput) || 0);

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
      const payload: ListingPayload = {
        title: trimmedTitle,
        price: numericPrice,
        priceOrReward: isFree || numericPrice === 0 ? 'Free' : String(numericPrice),
        category,
        condition,
        location: location.trim(),
        providerName: sellerName.trim() || defaultSellerName || 'Seller',
        contact: contact.trim(),
        description: description.trim(),
        images: uploadedUrls,
        status: existing?.status === 'sold' ? 'sold' : 'available',
        userId: existing?.userId || userId,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      await onSave(payload, initialListing?.id);
    } catch (err: any) {
      setError(err?.message || 'Could not post listing.');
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
          <h2 className="text-lg font-bold text-[#1c1e21]">
            {initialListing ? 'Edit listing' : 'Create new listing'}
          </h2>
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
          {/* Photos up to 4 */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[#65676b]">
                Photos ({images.length}/4)
              </label>
              {images.length < 4 && (
                <label className="cursor-pointer text-xs font-semibold text-[#1877f2] hover:underline">
                  Add photos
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

            {images.length === 0 ? (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#ced0d4] bg-[#f0f2f5] py-7 text-center transition hover:border-[#1877f2] hover:bg-[#e7f3ff]/40">
                <ImagePlus className="h-7 w-7 text-[#65676b]" />
                <span className="text-sm font-semibold text-[#1c1e21]">Add up to 4 photos</span>
                <span className="text-xs text-[#65676b]">First photo is used as the cover</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleSelectImages}
                  disabled={saving}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {images.map((item, idx) => (
                  <div
                    key={`${idx}-${item.preview.slice(0, 24)}`}
                    className="relative aspect-square overflow-hidden rounded-lg border border-[#e4e6eb] bg-[#f0f2f5]"
                  >
                    <img
                      src={item.preview}
                      alt={`Listing photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {images.length < 4 && (
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#ced0d4] bg-[#f0f2f5] text-[#65676b] transition hover:border-[#1877f2] hover:text-[#1877f2]">
                    <ImagePlus className="h-5 w-5" />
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
            )}
          </div>

          {/* Title */}
          <div>
            <label htmlFor="listing-title" className="mb-1 block text-xs font-semibold text-[#65676b]">
              Title *
            </label>
            <input
              id="listing-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What are you selling or offering?"
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            />
          </div>

          {/* Price & Category */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="listing-price" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Price {category === 'Free Stuff' ? '(Free)' : ''}
              </label>
              <input
                id="listing-price"
                type="number"
                min="0"
                step="0.01"
                disabled={category === 'Free Stuff'}
                value={category === 'Free Stuff' ? '0' : priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="0 for Free"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2] disabled:bg-[#f0f2f5] disabled:text-[#65676b]"
              />
            </div>

            <div>
              <label htmlFor="listing-category" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Category
              </label>
              <select
                id="listing-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              >
                {LISTING_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Condition & Location */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="listing-condition" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Condition
              </label>
              <select
                id="listing-condition"
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              >
                {LISTING_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="listing-location" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Location
              </label>
              <input
                id="listing-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City or area"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          {/* Seller & Contact */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="listing-seller" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Seller name
              </label>
              <input
                id="listing-seller"
                type="text"
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>

            <div>
              <label htmlFor="listing-contact" className="mb-1 block text-xs font-semibold text-[#65676b]">
                Contact (phone or email)
              </label>
              <input
                id="listing-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Phone or email"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="listing-desc" className="mb-1 block text-xs font-semibold text-[#65676b]">
              Description
            </label>
            <textarea
              id="listing-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share details, pickup info, or anything buyers should know."
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            />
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
            {initialListing ? 'Save changes' : 'Post listing'}
          </button>
        </div>
      </form>
    </div>
  );
}
