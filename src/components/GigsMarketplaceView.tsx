import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Car,
  Check,
  ClipboardList,
  Dog,
  Hammer,
  ImagePlus,
  Laptop,
  LayoutGrid,
  Leaf,
  Loader2,
  MapPin,
  MessageSquare,
  Navigation,
  Package,
  PartyPopper,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { OsmLocationPicker } from './OsmLocationPicker';
import { uploadDocumentToStorage } from '../lib/supabase';
import {
  formatConversationTimestamp,
  type BoardPost,
  type ChatUser,
  type GigRequest,
} from '../lib/chatTypes';

export const CASUAL_GIG_CATEGORIES = [
  { id: 'Moving & Lifting', label: 'Moving & Lifting', icon: Package },
  { id: 'Cleaning', label: 'Cleaning', icon: Sparkles },
  { id: 'Yard & Garden', label: 'Yard & Garden', icon: Leaf },
  { id: 'Errands & Delivery', label: 'Errands & Delivery', icon: Car },
  { id: 'Pet Care', label: 'Pet Care', icon: Dog },
  { id: 'Handyman', label: 'Handyman', icon: Hammer },
  { id: 'Tech Help', label: 'Tech Help', icon: Laptop },
  { id: 'Event Help', label: 'Event Help', icon: PartyPopper },
  { id: 'Other', label: 'Other', icon: Wrench },
] as const;

function getCategoryIcon(category: string) {
  const match = CASUAL_GIG_CATEGORIES.find(
    (c) => c.id.toLowerCase() === (category || '').trim().toLowerCase()
  );
  return match ? match.icon : Zap;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.readAsDataURL(file);
  });
}

interface GigsMarketplaceViewProps {
  currentUser: ChatUser | null;
  isGuest?: boolean;
  posts: BoardPost[];
  gigRequests: GigRequest[];
  loading: boolean;
  onSaveGig: (
    payload: {
      title: string;
      organization: string;
      location: string;
      destLat?: number;
      destLng?: number;
      pay: string;
      whenText: string;
      images: string[];
      description: string;
      status: 'open' | 'closed';
    },
    existingId?: string
  ) => Promise<void>;
  onDeleteGig: (postId: string) => Promise<void>;
  onMessagePoster: (post: BoardPost) => void;
  onRequestGig: (post: BoardPost) => Promise<void>;
  onCancelGigRequest: (requestId: string) => Promise<void>;
  onRespondGigRequest: (request: GigRequest, status: 'accepted' | 'declined') => Promise<void>;
  onOpenNavigation: (request: GigRequest) => void;
  onRequestCancel: (request: GigRequest) => void;
  onRequireSignIn?: () => void;
}

export function GigsMarketplaceView({
  currentUser,
  isGuest = false,
  posts,
  gigRequests,
  loading,
  onSaveGig,
  onDeleteGig,
  onMessagePoster,
  onRequestGig,
  onCancelGigRequest,
  onRespondGigRequest,
  onOpenNavigation,
  onRequestCancel,
  onRequireSignIn,
}: GigsMarketplaceViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [openOnly, setOpenOnly] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);

  // Selected detail modal
  const [selectedGigId, setSelectedGigId] = useState<string | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  // Post / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Moving & Lifting');
  const [pay, setPay] = useState('');
  const [location, setLocation] = useState('');
  const [destLat, setDestLat] = useState<number | undefined>(undefined);
  const [destLng, setDestLng] = useState<number | undefined>(undefined);
  const [whenText, setWhenText] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<'form' | BoardPost | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Only show real user-created casual gigs
  const userCreatedGigs = useMemo(
    () => posts.filter((p) => p.kind === 'gig' && Boolean(p.userId)),
    [posts]
  );

  const myGigsCount = useMemo(
    () => (currentUser ? userCreatedGigs.filter((g) => g.userId === currentUser.id).length : 0),
    [userCreatedGigs, currentUser]
  );

  const filteredGigs = useMemo(() => {
    return userCreatedGigs.filter((gig) => {
      if (mineOnly && (!currentUser || gig.userId !== currentUser.id)) return false;
      if (openOnly && gig.status !== 'open') return false;
      if (selectedCategory !== 'all' && gig.organization.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        gig.title.toLowerCase().includes(normalizedQuery) ||
        gig.organization.toLowerCase().includes(normalizedQuery) ||
        gig.location.toLowerCase().includes(normalizedQuery) ||
        gig.pay.toLowerCase().includes(normalizedQuery) ||
        (gig.whenText || '').toLowerCase().includes(normalizedQuery) ||
        gig.description.toLowerCase().includes(normalizedQuery) ||
        gig.posterName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [userCreatedGigs, mineOnly, currentUser, openOnly, selectedCategory, normalizedQuery]);

  const selectedGig = useMemo(
    () => (selectedGigId ? userCreatedGigs.find((g) => g.id === selectedGigId) || null : null),
    [userCreatedGigs, selectedGigId]
  );

  const openCreateModal = () => {
    if (isGuest || !currentUser) {
      onRequireSignIn?.();
      return;
    }
    setEditingId(null);
    setTitle('');
    setCategory('Moving & Lifting');
    setPay('');
    setLocation('');
    setDestLat(undefined);
    setDestLng(undefined);
    setWhenText('');
    setDescription('');
    setStatus('open');
    setImages([]);
    setNotice(null);
    setFormOpen(true);
  };

  const openEditModal = (gig: BoardPost) => {
    setSelectedGigId(null);
    setEditingId(gig.id);
    setTitle(gig.title);
    setCategory(
      CASUAL_GIG_CATEGORIES.some((c) => c.id.toLowerCase() === gig.organization.toLowerCase())
        ? CASUAL_GIG_CATEGORIES.find((c) => c.id.toLowerCase() === gig.organization.toLowerCase())!.id
        : 'Other'
    );
    setPay(gig.pay);
    setLocation(gig.location);
    setDestLat(gig.destLat);
    setDestLng(gig.destLng);
    setWhenText(gig.whenText || '');
    setDescription(gig.description);
    setStatus(gig.status);
    setImages(gig.images || []);
    setNotice(null);
    setFormOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !currentUser) return;

    const remaining = Math.max(0, 4 - images.length);
    const toUpload = files.slice(0, remaining);
    if (toUpload.length === 0) return;

    setUploadingPhoto(true);
    setNotice(null);
    try {
      const nextUrls: string[] = [];
      for (const file of toUpload) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await readFileAsDataUrl(file);
        const url = await uploadDocumentToStorage(
          currentUser.id,
          'market-images',
          dataUrl,
          file.name,
          file.type
        );
        nextUrls.push(url);
      }
      setImages((prev) => [...prev, ...nextUrls].slice(0, 4));
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not upload photo.' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setNotice({ type: 'err', text: 'Please add a short title for your gig.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await onSaveGig(
        {
          title: title.trim(),
          organization: category,
          location: location.trim(),
          destLat,
          destLng,
          pay: pay.trim(),
          whenText: whenText.trim(),
          images,
          description: description.trim(),
          status,
        },
        editingId || undefined
      );
      setFormOpen(false);
      setEditingId(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not save gig.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (gig: BoardPost) => {
    const nextStatus = gig.status === 'open' ? 'closed' : 'open';
    await onSaveGig(
      {
        title: gig.title,
        organization: gig.organization,
        location: gig.location,
        destLat: gig.destLat,
        destLng: gig.destLng,
        pay: gig.pay,
        whenText: gig.whenText || '',
        images: gig.images || [],
        description: gig.description,
        status: nextStatus,
      },
      gig.id
    );
  };

  const handlePinConfirm = async (coords: { lat: number; lng: number }, pickedLabel: string) => {
    if (pickerTarget === 'form') {
      setDestLat(coords.lat);
      setDestLng(coords.lng);
      if (!location.trim() && pickedLabel) {
        setLocation(pickedLabel);
      }
      setPickerTarget(null);
      return;
    }
    if (pickerTarget) {
      const targetGig = pickerTarget;
      setPickerTarget(null);
      await onSaveGig(
        {
          title: targetGig.title,
          organization: targetGig.organization,
          location: targetGig.location || pickedLabel,
          destLat: coords.lat,
          destLng: coords.lng,
          pay: targetGig.pay,
          whenText: targetGig.whenText || '',
          images: targetGig.images || [],
          description: targetGig.description,
          status: targetGig.status,
        },
        targetGig.id
      );
    }
  };

  return (
    <div className="flex h-full flex-col bg-transparent text-[#1c1e21]">
      {/* Sticky Facebook Marketplace-style Top Bar */}
      <header className="shrink-0 border-b border-slate-300/60 bg-white/88 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center gap-3">
          <h1 className="font-display shrink-0 text-xl font-bold tracking-tight text-[#1c1e21]">
            GiGs
          </h1>

          <label className="relative min-w-0 flex-1 max-w-xl">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search casual gigs nearby..."
              aria-label="Search casual gigs"
              className="h-9 w-full rounded-full bg-[#f0f2f5] pr-9 pl-10 text-sm text-[#1c1e21] placeholder:text-[#65676b] outline-none transition focus:bg-[#e7eaee] focus:ring-2 focus:ring-[#1877f2]/25"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#d8dadf] text-[#1c1e21] hover:bg-[#c9ccd1]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#1877f2] px-3 text-xs font-semibold text-white transition hover:bg-[#166fe5] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Post gig</span>
            <span className="sm:hidden">Post</span>
          </button>
        </div>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 overflow-hidden">
        {/* Desktop Marketplace Left Rail */}
        <aside className="hidden w-[272px] shrink-0 flex-col overflow-y-auto border-r border-slate-300/60 bg-white/82 px-3 py-4 backdrop-blur-md lg:flex">
          <button
            type="button"
            onClick={openCreateModal}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#e7f3ff] px-3 text-sm font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
          >
            <Plus className="h-4 w-4" />
            Post casual gig
          </button>

          <div className="mt-4 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setMineOnly(false);
                setSelectedCategory('all');
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm font-medium transition ${
                !mineOnly && selectedCategory === 'all'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'text-[#1c1e21] hover:bg-slate-100/80'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  !mineOnly && selectedCategory === 'all'
                    ? 'bg-[#1877f2] text-white'
                    : 'bg-[#e4e6eb] text-black'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </span>
              <span className="flex-1 truncate">Browse all</span>
              <span className="text-xs font-semibold text-[#65676b] tabular-nums">
                {userCreatedGigs.length}
              </span>
            </button>

            {currentUser && (
              <button
                type="button"
                onClick={() => setMineOnly((prev) => !prev)}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm font-medium transition ${
                  mineOnly ? 'bg-[#e7f3ff] text-[#1877f2]' : 'text-[#1c1e21] hover:bg-slate-100/80'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    mineOnly ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-black'
                  }`}
                >
                  <ClipboardList className="h-4 w-4" />
                </span>
                <span className="flex-1 truncate">Your gigs</span>
                <span className="text-xs font-semibold text-[#65676b] tabular-nums">
                  {myGigsCount}
                </span>
              </button>
            )}
          </div>

          <div className="my-3.5 border-t border-slate-200/80" />

          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-xs font-semibold text-[#65676b]">Categories</p>
            <button
              type="button"
              onClick={() => setOpenOnly((prev) => !prev)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                openOnly ? 'bg-[#e7f3ff] text-[#1877f2]' : 'bg-[#f0f2f5] text-[#65676b] hover:bg-[#e4e6eb]'
              }`}
            >
              {openOnly ? 'Open only' : 'All'}
            </button>
          </div>

          <div className="space-y-0.5">
            {CASUAL_GIG_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = selectedCategory === cat.id && !mineOnly;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setMineOnly(false);
                    setSelectedCategory(active ? 'all' : cat.id);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[13.5px] font-medium transition ${
                    active ? 'bg-[#e7f3ff] text-[#1877f2]' : 'text-[#1c1e21] hover:bg-slate-100/80'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      active ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-black'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Marketplace Grid */}
        <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 lg:px-6">
          {/* Mobile Horizontal Filters */}
          <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden">
            <button
              type="button"
              onClick={() => {
                setMineOnly(false);
                setSelectedCategory('all');
              }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                !mineOnly && selectedCategory === 'all'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'bg-white/90 text-[#1c1e21]'
              }`}
            >
              All
            </button>
            {currentUser && (
              <button
                type="button"
                onClick={() => setMineOnly((prev) => !prev)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  mineOnly ? 'bg-[#e7f3ff] text-[#1877f2]' : 'bg-white/90 text-[#1c1e21]'
                }`}
              >
                Your gigs ({myGigsCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpenOnly((prev) => !prev)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                openOnly ? 'bg-[#e7f3ff] text-[#1877f2]' : 'bg-white/90 text-[#1c1e21]'
              }`}
            >
              Open only
            </button>
            {CASUAL_GIG_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setMineOnly(false);
                  setSelectedCategory(selectedCategory === cat.id ? 'all' : cat.id);
                }}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  !mineOnly && selectedCategory === cat.id
                    ? 'bg-[#1877f2] text-white'
                    : 'bg-white/90 text-[#4b4f56]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="mb-3 flex items-end justify-between gap-2 px-0.5">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#1c1e21]">
                {mineOnly
                  ? 'Your posted gigs'
                  : selectedCategory === 'all'
                    ? "Today's casual gigs"
                    : selectedCategory}
              </h2>
              <p className="text-xs text-[#4b4f56] tabular-nums">
                {filteredGigs.length} {filteredGigs.length === 1 ? 'listing' : 'listings'}
                {openOnly ? ' · Open only' : ''}
              </p>
            </div>
            {loading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4b4f56]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading
              </span>
            )}
          </div>

          {filteredGigs.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/75 bg-white/88 px-6 py-16 text-center backdrop-blur-md">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e4e6eb] text-black">
                <Zap className="h-6 w-6" />
              </span>
              <p className="text-base font-semibold text-[#1c1e21]">
                {normalizedQuery
                  ? 'No gigs match your search'
                  : mineOnly
                    ? "You haven't posted any casual gigs yet"
                    : 'No casual gigs posted yet'}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#65676b]">
                {normalizedQuery
                  ? 'Try searching a different task, category, or neighborhood.'
                  : 'Post a quick, simple gig so people nearby can message you.'}
              </p>
              <button
                type="button"
                onClick={() => (normalizedQuery ? setSearchQuery('') : openCreateModal())}
                className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1877f2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
              >
                {normalizedQuery ? (
                  'Clear search'
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Post casual gig
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 xl:grid-cols-4">
              {filteredGigs.map((gig) => {
                const Icon = getCategoryIcon(gig.organization);
                const isOwner = currentUser?.id === gig.userId;
                const pendingCount = isOwner
                  ? gigRequests.filter((r) => r.gigId === gig.id && r.status === 'pending').length
                  : 0;
                const myReq =
                  !isOwner && currentUser
                    ? gigRequests.find((r) => r.gigId === gig.id && r.requesterId === currentUser.id)
                    : undefined;
                return (
                  <button
                    key={gig.id}
                    type="button"
                    onClick={() => {
                      setSelectedGigId(gig.id);
                      setActivePhotoIndex(0);
                    }}
                    className="group flex flex-col overflow-hidden rounded-lg bg-white/95 text-left shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition hover:shadow-[0_4px_14px_rgba(0,0,0,0.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                  >
                    <div className="relative aspect-square w-full overflow-hidden bg-[#e4e6eb]">
                      {gig.images[0] ? (
                        <img
                          src={gig.images[0]}
                          alt={gig.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#e7f3ff] to-[#f0f2f5] text-[#1877f2]">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs">
                            <Icon className="h-6 w-6 stroke-[1.7]" />
                          </span>
                          <span className="max-w-[85%] truncate text-[11px] font-semibold text-[#4b4f56]">
                            {gig.organization || 'Casual gig'}
                          </span>
                        </div>
                      )}
                      {pendingCount > 0 ? (
                        <span className="absolute top-2 left-2 rounded-md bg-black px-2 py-0.5 text-[10px] font-bold text-white shadow-xs tabular-nums">
                          {pendingCount} {pendingCount === 1 ? 'request' : 'requests'}
                        </span>
                      ) : myReq?.status === 'accepted' ? (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          <Navigation className="h-2.5 w-2.5" />
                          Accepted
                        </span>
                      ) : myReq?.status === 'pending' ? (
                        <span className="absolute top-2 left-2 rounded-md bg-[#1877f2] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          Requested
                        </span>
                      ) : gig.status === 'closed' ? (
                        <span className="absolute top-2 left-2 rounded-md bg-[#1c1e21]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Closed
                        </span>
                      ) : null}
                      {typeof gig.destLat === 'number' && typeof gig.destLng === 'number' && (
                        <span
                          title="Pinned on OpenStreetMap"
                          className="absolute right-2 bottom-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/92 text-black shadow-xs"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                      <p className="truncate text-[16px] font-bold leading-snug text-[#1c1e21] tabular-nums">
                        {gig.pay || 'Negotiable'}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[13.5px] font-medium leading-snug text-[#1c1e21]">
                        {gig.title}
                      </p>
                      <div className="mt-auto pt-1.5 space-y-0.5 text-[11.5px] text-[#65676b]">
                        {gig.location && (
                          <p className="truncate">{gig.location}</p>
                        )}
                        {gig.whenText && (
                          <p className="truncate">{gig.whenText}</p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Marketplace Gig Detail Modal */}
      {selectedGig && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setSelectedGigId(null)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:flex-row sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Photo Viewer */}
            <div className="relative flex w-full shrink-0 flex-col bg-[#f0f2f5] sm:w-[54%]">
              <div className="relative aspect-square w-full overflow-hidden bg-[#e4e6eb] sm:aspect-auto sm:h-full sm:min-h-[340px]">
                {selectedGig.images[activePhotoIndex] ? (
                  <img
                    src={selectedGig.images[activePhotoIndex]}
                    alt={selectedGig.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (() => {
                    const CatIcon = getCategoryIcon(selectedGig.organization);
                    return (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#e7f3ff] to-[#f0f2f5] text-[#1877f2]">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-sm">
                          <CatIcon className="h-8 w-8" />
                        </span>
                        <span className="text-xs font-semibold text-[#4b4f56]">
                          {selectedGig.organization || 'Casual gig'}
                        </span>
                      </div>
                    );
                  })()
                )}

                <button
                  type="button"
                  onClick={() => setSelectedGigId(null)}
                  aria-label="Close listing"
                  className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-black shadow-sm hover:bg-white sm:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {selectedGig.images.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto bg-white p-2">
                  {selectedGig.images.map((url, idx) => (
                    <button
                      key={`${url}_${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 ${
                        idx === activePhotoIndex ? 'border-[#1877f2]' : 'border-transparent opacity-70'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`Photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Listing Details */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
              <div className="hidden justify-end sm:flex">
                <button
                  type="button"
                  onClick={() => setSelectedGigId(null)}
                  aria-label="Close listing"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e4e6eb] text-black hover:bg-[#d8dadf]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                <h2 className="text-xl font-bold leading-snug text-[#1c1e21]">
                  {selectedGig.title}
                </h2>
                <p className="text-lg font-bold text-[#1c1e21] tabular-nums">
                  {selectedGig.pay || 'Negotiable'}
                </p>
                <p className="text-xs text-[#65676b]">
                  {[
                    selectedGig.organization || 'Casual gig',
                    selectedGig.status === 'closed' ? 'Closed' : 'Open',
                    formatConversationTimestamp(selectedGig.createdAt),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              {(selectedGig.location || selectedGig.whenText) && (
                <div className="mt-4 space-y-1.5 text-sm text-[#1c1e21]">
                  {selectedGig.location && (
                    <p className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-[#65676b]" />
                      <span>{selectedGig.location}</span>
                    </p>
                  )}
                  {selectedGig.whenText && (
                    <p className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 shrink-0 text-[#65676b]" />
                      <span>{selectedGig.whenText}</span>
                    </p>
                  )}
                </div>
              )}

              {selectedGig.description && (
                <div className="mt-4 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold text-[#65676b]">Details</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#1c1e21]">
                    {selectedGig.description}
                  </p>
                </div>
              )}

              {/* Poster info */}
              <div className="mt-5 flex items-center gap-2.5 border-t border-slate-200 pt-4">
                <Avatar
                  name={selectedGig.posterName}
                  src={selectedGig.posterPhotoURL}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1c1e21]">
                    {currentUser?.id === selectedGig.userId ? 'Posted by you' : selectedGig.posterName}
                  </p>
                  <p className="text-xs text-[#65676b]">Gig creator</p>
                </div>
              </div>

              <div className="mt-auto pt-5">
                {currentUser?.id === selectedGig.userId ? (
                  <div className="space-y-4">
                    {/* Incoming Requests for Owner */}
                    {(() => {
                      const incoming = gigRequests
                        .filter((r) => r.gigId === selectedGig.id)
                        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
                      return (
                        <div className="rounded-xl border border-slate-200 bg-[#f8f9fb] p-3">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#1c1e21]">
                              Requests ({incoming.length})
                            </p>
                            <button
                              type="button"
                              onClick={() => setPickerTarget(selectedGig)}
                              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-[#1877f2] ring-1 ring-slate-200 hover:bg-[#e7f3ff]"
                            >
                              <MapPin className="h-3 w-3" />
                              {typeof selectedGig.destLat === 'number' ? 'Update pin' : 'Pin destination'}
                            </button>
                          </div>

                          {incoming.length === 0 ? (
                            <p className="text-[11px] text-[#65676b]">
                              No requests yet. When someone requests this gig, you can accept them here.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {incoming.map((req) => (
                                <div
                                  key={req.id}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-white p-2 shadow-xs"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <Avatar
                                      name={req.requesterName}
                                      src={req.requesterPhotoURL}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-[#1c1e21]">
                                        {req.requesterName}
                                      </p>
                                      <p className="text-[10px] text-[#65676b]">
                                        {req.status === 'accepted'
                                          ? 'Accepted'
                                          : req.status === 'cancelled'
                                            ? `Cancelled${req.cancelReason ? `: ${req.cancelReason}` : ''}`
                                            : req.status === 'declined'
                                              ? 'Declined'
                                              : formatConversationTimestamp(req.createdAt)}
                                      </p>
                                    </div>
                                  </div>

                                  {req.status === 'pending' ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={requestBusyId === req.id}
                                        onClick={async () => {
                                          setRequestBusyId(req.id);
                                          try {
                                            await onRespondGigRequest(req, 'accepted');
                                          } finally {
                                            setRequestBusyId(null);
                                          }
                                        }}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                      >
                                        {requestBusyId === req.id ? (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                          <Check className="h-3 w-3" />
                                        )}
                                        Accept
                                      </button>
                                      <button
                                        type="button"
                                        disabled={requestBusyId === req.id}
                                        onClick={async () => {
                                          setRequestBusyId(req.id);
                                          try {
                                            await onRespondGigRequest(req, 'declined');
                                          } finally {
                                            setRequestBusyId(null);
                                          }
                                        }}
                                        className="inline-flex h-8 items-center rounded-lg bg-[#e4e6eb] px-2 text-[11px] font-semibold text-[#1c1e21] hover:bg-[#d8dadf] disabled:opacity-60"
                                      >
                                        Decline
                                      </button>
                                    </div>
                                  ) : req.status === 'accepted' ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedGigId(null);
                                          onOpenNavigation(req);
                                        }}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#e7f3ff] px-2.5 text-[11px] font-semibold text-[#1877f2] hover:bg-[#dbeafe]"
                                      >
                                        <Navigation className="h-3 w-3" />
                                        Map
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onRequestCancel(req)}
                                        className="inline-flex h-8 items-center rounded-lg bg-red-50 px-2 text-[11px] font-semibold text-red-600 hover:bg-red-100"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedGig)}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e4e6eb] px-3 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(selectedGig)}
                        className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-[#e7f3ff] px-3 text-xs font-semibold text-[#1877f2] hover:bg-[#dbeafe]"
                      >
                        {selectedGig.status === 'open' ? 'Mark closed' : 'Reopen'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteGig(selectedGig.id);
                          setSelectedGigId(null);
                        }}
                        className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-red-50 px-3 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  (() => {
                    const myReq = currentUser
                      ? gigRequests.find(
                          (r) => r.gigId === selectedGig.id && r.requesterId === currentUser.id
                        )
                      : undefined;
                    return (
                      <div className="space-y-2">
                        {myReq?.status === 'accepted' ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedGigId(null);
                                onOpenNavigation(myReq);
                              }}
                              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700"
                            >
                              <Navigation className="h-4 w-4" />
                              Open directions map
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestCancel(myReq)}
                              className="h-11 shrink-0 rounded-lg bg-red-50 px-3.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : myReq?.status === 'cancelled' ? (
                          <div className="space-y-2">
                            <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                              <span className="font-semibold">
                                Cancelled by {myReq.cancelledBy === currentUser?.id ? 'you' : myReq.cancelledByName || 'owner'}
                              </span>
                              {myReq.cancelReason ? ` · ${myReq.cancelReason}` : ''}
                            </div>
                            {selectedGig.status === 'open' && (
                              <button
                                type="button"
                                disabled={requestBusyId === selectedGig.id}
                                onClick={async () => {
                                  setRequestBusyId(selectedGig.id);
                                  try {
                                    await onRequestGig(selectedGig);
                                  } finally {
                                    setRequestBusyId(null);
                                  }
                                }}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 text-xs font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-60"
                              >
                                {requestBusyId === selectedGig.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Navigation className="h-3.5 w-3.5" />
                                )}
                                Request again
                              </button>
                            )}
                          </div>
                        ) : myReq?.status === 'pending' ? (
                          <div className="flex items-center gap-2">
                            <div className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e7f3ff] px-3 text-sm font-semibold text-[#1877f2]">
                              <Check className="h-4 w-4" />
                              Request pending
                            </div>
                            <button
                              type="button"
                              disabled={requestBusyId === myReq.id}
                              onClick={async () => {
                                setRequestBusyId(myReq.id);
                                try {
                                  await onCancelGigRequest(myReq.id);
                                } finally {
                                  setRequestBusyId(null);
                                }
                              }}
                              className="h-11 rounded-lg bg-[#e4e6eb] px-3.5 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf] disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : selectedGig.status === 'open' ? (
                          <button
                            type="button"
                            disabled={requestBusyId === selectedGig.id}
                            onClick={async () => {
                              if (isGuest || !currentUser) {
                                setSelectedGigId(null);
                                onRequireSignIn?.();
                                return;
                              }
                              setRequestBusyId(selectedGig.id);
                              try {
                                await onRequestGig(selectedGig);
                              } finally {
                                setRequestBusyId(null);
                              }
                            }}
                            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-60"
                          >
                            {requestBusyId === selectedGig.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Navigation className="h-4 w-4" />
                            )}
                            {myReq?.status === 'declined' ? 'Request again' : 'Request gig'}
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGigId(null);
                            onMessagePoster(selectedGig);
                          }}
                          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#e4e6eb] px-4 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
                        >
                          <MessageSquare className="h-4 w-4" />
                          Message {selectedGig.posterName.split(' ')[0]}
                        </button>
                      </div>
                    );
                  })()
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Casual Gig Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-bold text-[#1c1e21]">
                {editingId ? 'Edit casual gig' : 'Post a casual gig'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close form"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e4e6eb] text-black hover:bg-[#d8dadf]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-3.5 overflow-y-auto p-5">
              {/* Optional photos */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#1c1e21]">
                  Photos (optional · up to 4)
                </span>
                <div className="flex flex-wrap gap-2">
                  {images.map((url, idx) => (
                    <div
                      key={`${url}_${idx}`}
                      className="relative h-16 w-16 overflow-hidden rounded-lg border border-slate-200"
                    >
                      <img
                        src={url}
                        alt={`Upload ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove photo"
                        className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {images.length < 4 && (
                    <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-300 bg-[#f0f2f5] text-[10px] font-medium text-[#65676b] hover:border-[#1877f2] hover:text-[#1877f2]">
                      {uploadingPhoto ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                      <span>Add</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPhoto}
                        onChange={(e) => void handlePhotoUpload(e)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1c1e21]">What do you need help with?</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Carry a couch upstairs, walk my dog"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#1877f2] focus:ring-2 focus:ring-[#1877f2]/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1c1e21]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#1877f2]"
                  >
                    {CASUAL_GIG_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1c1e21]">Pay</label>
                  <input
                    type="text"
                    value={pay}
                    onChange={(e) => setPay(e.target.value)}
                    placeholder="e.g. $40 flat"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#1877f2] focus:ring-2 focus:ring-[#1877f2]/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1c1e21]">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Address or area"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#1877f2] focus:ring-2 focus:ring-[#1877f2]/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1c1e21]">When</label>
                  <input
                    type="text"
                    value={whenText}
                    onChange={(e) => setWhenText(e.target.value)}
                    placeholder="e.g. Today, 4 PM"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#1877f2] focus:ring-2 focus:ring-[#1877f2]/15"
                  />
                </div>
              </div>

              {/* Optional OpenStreetMap pin */}
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#f0f2f5] px-3 py-2">
                <div className="flex min-w-0 items-center gap-2 text-xs text-[#4b4f56]">
                  <MapPin
                    className={`h-4 w-4 shrink-0 ${
                      typeof destLat === 'number' ? 'text-emerald-600' : 'text-[#65676b]'
                    }`}
                  />
                  <span className="truncate font-medium">
                    {typeof destLat === 'number' && typeof destLng === 'number'
                      ? `Map pin set (${destLat.toFixed(4)}, ${destLng.toFixed(4)})`
                      : 'Add exact map pin (optional)'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPickerTarget('form')}
                    className="h-7 rounded-md bg-white px-2.5 text-[11px] font-semibold text-[#1877f2] shadow-xs hover:bg-[#e7f3ff]"
                  >
                    {typeof destLat === 'number' ? 'Change' : 'Pin on map'}
                  </button>
                  {typeof destLat === 'number' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDestLat(undefined);
                        setDestLng(undefined);
                      }}
                      aria-label="Clear pin"
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#65676b] shadow-xs hover:text-black"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1c1e21]">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share quick details about this simple task."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#1877f2] focus:ring-2 focus:ring-[#1877f2]/15"
                />
              </div>

              {notice && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {notice.text}
                </p>
              )}

              <button
                type="submit"
                disabled={saving || uploadingPhoto}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingId ? 'Save changes' : 'Publish gig'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* OpenStreetMap Destination Picker Modal */}
      {pickerTarget && (
        <OsmLocationPicker
          initialCoords={
            pickerTarget === 'form'
              ? typeof destLat === 'number' && typeof destLng === 'number'
                ? { lat: destLat, lng: destLng }
                : null
              : typeof pickerTarget.destLat === 'number' && typeof pickerTarget.destLng === 'number'
                ? { lat: pickerTarget.destLat, lng: pickerTarget.destLng }
                : null
          }
          initialLabel={pickerTarget === 'form' ? location : pickerTarget.location}
          onConfirm={(coords, pickedLabel) => void handlePinConfirm(coords, pickedLabel)}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
}
