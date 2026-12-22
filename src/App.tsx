/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Crosshair, Plus, Minus, Globe, Loader2, Users, Map, User as UserIcon, Wrench, Hammer, Settings, Compass, MapPin, Scissors, Ruler, PlusCircle, CheckCircle2, Phone, Briefcase, Star, X, Sparkles, Mail, Edit3, ShieldCheck, Navigation, ExternalLink, Eye, EyeOff, Download, Camera, Upload, Lock, LogOut, Volume2, VolumeX, Car, Trophy, Clock, AlertCircle, ThumbsUp, Check, Award, Power, Trash2, Store, Tag, Share2, Copy, FileText, Maximize2, ZoomIn, ZoomOut, Link2, XCircle, Snowflake, Image as ImageIcon, ShoppingBag, Coins, Calendar, ChevronLeft, ChevronRight, Bell, Info, Wallet, Menu, Smartphone, MoreVertical, Landmark, CreditCard } from 'lucide-react';

import splashWallpaperImg from './assets/images/newgigs_splash_wallpaper_1797416528215.jpg';
import {
  checkSupabaseConnection,
  uploadProfilePictureToStorage,
  uploadDocumentToStorage,
} from './lib/supabase';
import {
  auth,
  db,
  collection,
  doc,
  query,
  where,
  limit,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  getDoc,
  getDocs,
  onSnapshot,
  onAuthStateChanged,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  signInWithEmailPassword,
} from './lib/supabaseData';
import { PrivacyPolicy } from './pages/PrivacyPolicy';
import { TermsOfService } from './pages/TermsOfService';

enum DbOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface DbErrorInfo {
  error: string;
  operationType: DbOperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

function handleDbError(error: unknown, operationType: DbOperationType, path: string | null): never {
  const errMsg = error instanceof Error ? error.message : String(error);
  const errInfo: DbErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };
  console.error('Database Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function handleRealtimeError(error: unknown, context: string) {
  const errMsg = error instanceof Error ? error.message : String(error);
  console.warn(`${context}:`, errMsg);
}

interface ServiceItem {
  id: string;
  postType?: 'service' | 'gig';
  trade: string;
  name: string;
  description?: string;
  location: string;
  contact: string;
  budget?: string;
  scheduledPublishAt?: string;
  lat: number;
  lng: number;
  isOnline?: boolean;
  manuallyOffline?: boolean;
  rating: string;
  ratingCount?: number;
  ratingTotal?: number;
  completedGigs?: number;
  lastRating?: number;
  lastReview?: string;
  providerLogo?: string;
  providerVerified?: boolean;
  userId?: string;
  createdAt?: string;
}

function isGigPostItem(item: ServiceItem): boolean {
  return item.postType === 'gig' || (!item.postType && Boolean(item.budget || item.scheduledPublishAt));
}

function isGigScheduleDue(item: ServiceItem, nowMs: number): boolean {
  const raw = item.scheduledPublishAt?.trim();
  if (!raw) return true;
  const scheduledMs = new Date(raw).getTime();
  if (!isFinite(scheduledMs)) return true;
  return scheduledMs <= nowMs;
}

interface PostNotification {
  id: string;
  kind: 'service' | 'market';
  refId: string;
  title: string;
  subtitle: string;
  location: string;
  image?: string;
  createdAt: string;
}

function calculateDistanceMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8; // Earth radius in miles
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getMarkerScaleForZoom(zoom: number): number {
  if (!isFinite(zoom) || zoom >= 15) return 1;
  return Math.max(0.32, Number((1 - (15 - zoom) * 0.11).toFixed(2)));
}

function formatRelativeNotifTime(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = new Date(iso).getTime();
  if (!isFinite(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

interface MarketListing {
  id: string;
  type: 'referral' | 'market';
  title: string;
  category: string;
  description: string;
  priceOrReward?: string;
  currencyCode?: string;
  currencySymbol?: string;
  location: string;
  contact: string;
  images?: string[];
  lat?: number;
  lng?: number;
  providerName?: string;
  providerLogo?: string;
  providerVerified?: boolean;
  userId?: string;
  createdAt?: string;
}

interface MarketRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingPrice?: string;
  listingImage?: string;
  listingLocation?: string;
  ownerId: string;
  ownerName?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerContact?: string;
  buyerLocation?: string;
  buyerSelfieUrl?: string;
  buyerIsVerified?: boolean;
  requestType: 'viewing' | 'buy';
  preferredTime?: string;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected';
  ownerReply?: string;
  buyerNotified?: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CurrencyConfig {
  countryCode: string;
  countryName: string;
  code: string;
  symbol: string;
  name: string;
  exampleAmount: string;
}

const COUNTRY_CURRENCY_MAP: Record<string, CurrencyConfig> = {
  ZA: { countryCode: 'ZA', countryName: 'South Africa', code: 'ZAR', symbol: 'R', name: 'South African Rand', exampleAmount: '850' },
  GB: { countryCode: 'GB', countryName: 'United Kingdom', code: 'GBP', symbol: '£', name: 'British Pound', exampleAmount: '95' },
  US: { countryCode: 'US', countryName: 'United States', code: 'USD', symbol: '$', name: 'US Dollar', exampleAmount: '120' },
  CA: { countryCode: 'CA', countryName: 'Canada', code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', exampleAmount: '150' },
  AU: { countryCode: 'AU', countryName: 'Australia', code: 'AUD', symbol: 'A$', name: 'Australian Dollar', exampleAmount: '180' },
  NZ: { countryCode: 'NZ', countryName: 'New Zealand', code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', exampleAmount: '190' },
  NG: { countryCode: 'NG', countryName: 'Nigeria', code: 'NGN', symbol: '₦', name: 'Nigerian Naira', exampleAmount: '25000' },
  KE: { countryCode: 'KE', countryName: 'Kenya', code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', exampleAmount: '3500' },
  GH: { countryCode: 'GH', countryName: 'Ghana', code: 'GHS', symbol: '₵', name: 'Ghanaian Cedi', exampleAmount: '450' },
  BW: { countryCode: 'BW', countryName: 'Botswana', code: 'BWP', symbol: 'P', name: 'Botswana Pula', exampleAmount: '600' },
  NA: { countryCode: 'NA', countryName: 'Namibia', code: 'NAD', symbol: 'N$', name: 'Namibian Dollar', exampleAmount: '850' },
  ZW: { countryCode: 'ZW', countryName: 'Zimbabwe', code: 'USD', symbol: '$', name: 'US Dollar', exampleAmount: '120' },
  ZM: { countryCode: 'ZM', countryName: 'Zambia', code: 'ZMW', symbol: 'ZK', name: 'Zambian Kwacha', exampleAmount: '950' },
  TZ: { countryCode: 'TZ', countryName: 'Tanzania', code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling', exampleAmount: '65000' },
  UG: { countryCode: 'UG', countryName: 'Uganda', code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling', exampleAmount: '95000' },
  RW: { countryCode: 'RW', countryName: 'Rwanda', code: 'RWF', symbol: 'FRw', name: 'Rwandan Franc', exampleAmount: '35000' },
  ET: { countryCode: 'ET', countryName: 'Ethiopia', code: 'ETB', symbol: 'Br', name: 'Ethiopian Birr', exampleAmount: '2800' },
  EG: { countryCode: 'EG', countryName: 'Egypt', code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', exampleAmount: '1500' },
  MA: { countryCode: 'MA', countryName: 'Morocco', code: 'MAD', symbol: 'MAD', name: 'Moroccan Dirham', exampleAmount: '450' },
  DZ: { countryCode: 'DZ', countryName: 'Algeria', code: 'DZD', symbol: 'DA', name: 'Algerian Dinar', exampleAmount: '4500' },
  TN: { countryCode: 'TN', countryName: 'Tunisia', code: 'TND', symbol: 'DT', name: 'Tunisian Dinar', exampleAmount: '120' },
  IN: { countryCode: 'IN', countryName: 'India', code: 'INR', symbol: '₹', name: 'Indian Rupee', exampleAmount: '2500' },
  PK: { countryCode: 'PK', countryName: 'Pakistan', code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', exampleAmount: '8500' },
  BD: { countryCode: 'BD', countryName: 'Bangladesh', code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', exampleAmount: '3500' },
  LK: { countryCode: 'LK', countryName: 'Sri Lanka', code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', exampleAmount: '9500' },
  PH: { countryCode: 'PH', countryName: 'Philippines', code: 'PHP', symbol: '₱', name: 'Philippine Peso', exampleAmount: '2500' },
  ID: { countryCode: 'ID', countryName: 'Indonesia', code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', exampleAmount: '450000' },
  MY: { countryCode: 'MY', countryName: 'Malaysia', code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', exampleAmount: '220' },
  SG: { countryCode: 'SG', countryName: 'Singapore', code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', exampleAmount: '150' },
  TH: { countryCode: 'TH', countryName: 'Thailand', code: 'THB', symbol: '฿', name: 'Thai Baht', exampleAmount: '1200' },
  VN: { countryCode: 'VN', countryName: 'Vietnam', code: 'VND', symbol: '₫', name: 'Vietnamese Dong', exampleAmount: '750000' },
  JP: { countryCode: 'JP', countryName: 'Japan', code: 'JPY', symbol: '¥', name: 'Japanese Yen', exampleAmount: '15000' },
  CN: { countryCode: 'CN', countryName: 'China', code: 'CNY', symbol: '¥', name: 'Chinese Yuan', exampleAmount: '450' },
  KR: { countryCode: 'KR', countryName: 'South Korea', code: 'KRW', symbol: '₩', name: 'South Korean Won', exampleAmount: '85000' },
  HK: { countryCode: 'HK', countryName: 'Hong Kong', code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', exampleAmount: '480' },
  TW: { countryCode: 'TW', countryName: 'Taiwan', code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', exampleAmount: '1800' },
  AE: { countryCode: 'AE', countryName: 'United Arab Emirates', code: 'AED', symbol: 'AED', name: 'UAE Dirham', exampleAmount: '400' },
  SA: { countryCode: 'SA', countryName: 'Saudi Arabia', code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', exampleAmount: '420' },
  QA: { countryCode: 'QA', countryName: 'Qatar', code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', exampleAmount: '400' },
  KW: { countryCode: 'KW', countryName: 'Kuwait', code: 'KWD', symbol: 'KD', name: 'Kuwaiti Dinar', exampleAmount: '35' },
  IL: { countryCode: 'IL', countryName: 'Israel', code: 'ILS', symbol: '₪', name: 'Israeli Shekel', exampleAmount: '380' },
  TR: { countryCode: 'TR', countryName: 'Turkey', code: 'TRY', symbol: '₺', name: 'Turkish Lira', exampleAmount: '1800' },
  BR: { countryCode: 'BR', countryName: 'Brazil', code: 'BRL', symbol: 'R$', name: 'Brazilian Real', exampleAmount: '350' },
  MX: { countryCode: 'MX', countryName: 'Mexico', code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', exampleAmount: '1500' },
  AR: { countryCode: 'AR', countryName: 'Argentina', code: 'ARS', symbol: 'AR$', name: 'Argentine Peso', exampleAmount: '45000' },
  CO: { countryCode: 'CO', countryName: 'Colombia', code: 'COP', symbol: 'COL$', name: 'Colombian Peso', exampleAmount: '180000' },
  CL: { countryCode: 'CL', countryName: 'Chile', code: 'CLP', symbol: 'CLP$', name: 'Chilean Peso', exampleAmount: '45000' },
  PE: { countryCode: 'PE', countryName: 'Peru', code: 'PEN', symbol: 'S/', name: 'Peruvian Sol', exampleAmount: '250' },
  CH: { countryCode: 'CH', countryName: 'Switzerland', code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', exampleAmount: '110' },
  NO: { countryCode: 'NO', countryName: 'Norway', code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', exampleAmount: '950' },
  SE: { countryCode: 'SE', countryName: 'Sweden', code: 'SEK', symbol: 'kr', name: 'Swedish Krona', exampleAmount: '950' },
  DK: { countryCode: 'DK', countryName: 'Denmark', code: 'DKK', symbol: 'kr', name: 'Danish Krone', exampleAmount: '750' },
  PL: { countryCode: 'PL', countryName: 'Poland', code: 'PLN', symbol: 'zł', name: 'Polish Zloty', exampleAmount: '380' },
  CZ: { countryCode: 'CZ', countryName: 'Czechia', code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', exampleAmount: '2200' },
  HU: { countryCode: 'HU', countryName: 'Hungary', code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', exampleAmount: '32000' },
  RO: { countryCode: 'RO', countryName: 'Romania', code: 'RON', symbol: 'lei', name: 'Romanian Leu', exampleAmount: '450' },
  UA: { countryCode: 'UA', countryName: 'Ukraine', code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia', exampleAmount: '2500' },
  RU: { countryCode: 'RU', countryName: 'Russia', code: 'RUB', symbol: '₽', name: 'Russian Ruble', exampleAmount: '4500' },
  DE: { countryCode: 'DE', countryName: 'Germany', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  FR: { countryCode: 'FR', countryName: 'France', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  ES: { countryCode: 'ES', countryName: 'Spain', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  IT: { countryCode: 'IT', countryName: 'Italy', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  NL: { countryCode: 'NL', countryName: 'Netherlands', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  BE: { countryCode: 'BE', countryName: 'Belgium', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  AT: { countryCode: 'AT', countryName: 'Austria', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  PT: { countryCode: 'PT', countryName: 'Portugal', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  IE: { countryCode: 'IE', countryName: 'Ireland', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  FI: { countryCode: 'FI', countryName: 'Finland', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  GR: { countryCode: 'GR', countryName: 'Greece', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  HR: { countryCode: 'HR', countryName: 'Croatia', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  SK: { countryCode: 'SK', countryName: 'Slovakia', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' },
  SI: { countryCode: 'SI', countryName: 'Slovenia', code: 'EUR', symbol: '€', name: 'Euro', exampleAmount: '110' }
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Africa/Johannesburg': 'ZA',
  'Europe/London': 'GB',
  'Africa/Lagos': 'NG',
  'Africa/Nairobi': 'KE',
  'Africa/Accra': 'GH',
  'Africa/Gaborone': 'BW',
  'Africa/Windhoek': 'NA',
  'Africa/Harare': 'ZW',
  'Africa/Lusaka': 'ZM',
  'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Kampala': 'UG',
  'Africa/Kigali': 'RW',
  'Africa/Addis_Ababa': 'ET',
  'Africa/Cairo': 'EG',
  'Africa/Casablanca': 'MA',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Perth': 'AU',
  'Pacific/Auckland': 'NZ',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Karachi': 'PK',
  'Asia/Dhaka': 'BD',
  'Asia/Manila': 'PH',
  'Asia/Jakarta': 'ID',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Singapore': 'SG',
  'Asia/Bangkok': 'TH',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Tokyo': 'JP',
  'Asia/Shanghai': 'CN',
  'Asia/Seoul': 'KR',
  'Asia/Hong_Kong': 'HK',
  'Asia/Taipei': 'TW',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Qatar': 'QA',
  'Asia/Jerusalem': 'IL',
  'Europe/Istanbul': 'TR',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Bogota': 'CO',
  'America/Santiago': 'CL',
  'America/Lima': 'PE',
  'Europe/Zurich': 'CH',
  'Europe/Oslo': 'NO',
  'Europe/Stockholm': 'SE',
  'Europe/Copenhagen': 'DK',
  'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ',
  'Europe/Budapest': 'HU',
  'Europe/Bucharest': 'RO',
  'Europe/Kyiv': 'UA',
  'Europe/Moscow': 'RU',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Vienna': 'AT',
  'Europe/Lisbon': 'PT',
  'Europe/Dublin': 'IE',
  'Europe/Helsinki': 'FI',
  'Europe/Athens': 'GR'
};

function getCurrencyForCountryCode(countryCode?: string | null, fallbackCountryName?: string): CurrencyConfig {
  const codeUpper = (countryCode || '').trim().toUpperCase();
  if (codeUpper && COUNTRY_CURRENCY_MAP[codeUpper]) {
    const base = COUNTRY_CURRENCY_MAP[codeUpper];
    return fallbackCountryName ? { ...base, countryName: fallbackCountryName } : base;
  }
  const usDefault = COUNTRY_CURRENCY_MAP.US;
  if (fallbackCountryName) {
    return { ...usDefault, countryCode: codeUpper || 'US', countryName: fallbackCountryName };
  }
  return usDefault;
}

function detectInitialCountryCode(): string {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('osm_currency_manual');
    } catch {}
    const saved = localStorage.getItem('osm_user_country_code');
    if (saved && COUNTRY_CURRENCY_MAP[saved.toUpperCase()]) {
      return saved.toUpperCase();
    }
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && TIMEZONE_TO_COUNTRY[tz]) {
        return TIMEZONE_TO_COUNTRY[tz];
      }
    } catch {}
    try {
      const langs = navigator.languages && navigator.languages.length > 0 ? navigator.languages : [navigator.language];
      for (const lang of langs) {
        if (!lang) continue;
        const parts = lang.split(/[-_]/);
        if (parts.length >= 2) {
          const region = parts[parts.length - 1].toUpperCase();
          if (COUNTRY_CURRENCY_MAP[region]) {
            return region;
          }
        }
      }
    } catch {}
  }
  return 'US';
}

function extractCountryCodeFromLocationText(locationText?: string): string | null {
  if (!locationText || !locationText.trim()) return null;
  const lower = locationText.toLowerCase();
  const entries = Object.values(COUNTRY_CURRENCY_MAP);
  for (const entry of entries) {
    if (lower.includes(entry.countryName.toLowerCase())) {
      return entry.countryCode;
    }
  }
  if (/\b(uk|england|scotland|wales|london|manchester|birmingham)\b/i.test(locationText)) return 'GB';
  if (/\b(usa|united states|california|texas|new york|florida)\b/i.test(locationText)) return 'US';
  if (/\b(south africa|johannesburg|cape town|durban|pretoria|gauteng|western cape|kwazulu)\b/i.test(locationText)) return 'ZA';
  if (/\b(nigeria|lagos|abuja)\b/i.test(locationText)) return 'NG';
  if (/\b(kenya|nairobi|mombasa)\b/i.test(locationText)) return 'KE';
  if (/\b(ghana|accra|kumasi)\b/i.test(locationText)) return 'GH';
  if (/\b(uae|dubai|abu dhabi)\b/i.test(locationText)) return 'AE';
  return null;
}

function formatPriceWithCurrencySymbol(rawValue: string | undefined, currency: CurrencyConfig, itemCurrencyCode?: string): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return '';
  const sep = currency.symbol.length > 1 && !currency.symbol.endsWith('$') ? ' ' : '';
  if (/^[\d\s,.]+$/.test(trimmed)) {
    return `${currency.symbol}${sep}${trimmed}`;
  }
  if (!itemCurrencyCode && /^\$\s*[\d,.]+/.test(trimmed)) {
    return trimmed.replace(/^\$\s*/, `${currency.symbol}${sep}`);
  }
  return trimmed;
}

function normalizeSellingPriceForSave(rawValue: string, currency: CurrencyConfig): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  const sep = currency.symbol.length > 1 && !currency.symbol.endsWith('$') ? ' ' : '';
  if (/^[\d\s,.]+$/.test(trimmed)) {
    return `${currency.symbol}${sep}${trimmed}`;
  }
  return trimmed;
}

const SUBSCRIPTION_PROFIT_PER_REFERRAL_USD = 15;
const CURRENCY_RATE_FROM_USD: Record<string, number> = {
  USD: 1,
  ZAR: 18,
  GBP: 0.79,
  EUR: 0.92,
  CAD: 1.36,
  AUD: 1.52,
  NZD: 1.65,
  NGN: 1550,
  KES: 130,
  GHS: 15,
  BWP: 13.5,
  NAD: 18,
  ZMW: 26,
  TZS: 2600,
  UGX: 3700,
  RWF: 1300,
  ETB: 115,
  EGP: 49,
  MAD: 10,
  DZD: 134,
  TND: 3.1,
  INR: 84,
  PKR: 278,
  BDT: 119,
  LKR: 300,
  PHP: 57,
  IDR: 15600,
  MYR: 4.4,
  SGD: 1.34,
  THB: 34,
  VND: 25000,
  JPY: 150,
  CNY: 7.2,
  KRW: 1360,
  HKD: 7.8,
  TWD: 32,
  AED: 3.67,
  SAR: 3.75,
  QAR: 3.64,
  KWD: 0.31,
  ILS: 3.7,
  TRY: 34,
  BRL: 5.5,
  MXN: 19,
  ARS: 980,
  COP: 4200,
  CLP: 950,
  PEN: 3.75,
  CHF: 0.88,
  NOK: 10.8,
  SEK: 10.6,
  DKK: 6.85,
  PLN: 4.0,
  CZK: 23.5,
  HUF: 370,
  RON: 4.6,
  UAH: 41,
  RUB: 95
};

function getSubscriptionProfitPerReferral(currency: CurrencyConfig): number {
  const rate = CURRENCY_RATE_FROM_USD[currency.code] ?? 1;
  const raw = SUBSCRIPTION_PROFIT_PER_REFERRAL_USD * rate;
  if (raw >= 1000) return Math.round(raw / 50) * 50;
  if (raw >= 100) return Math.round(raw / 5) * 5;
  return Math.round(raw * 100) / 100;
}

function formatCurrencyBalance(amount: number, currency: CurrencyConfig): string {
  const sep = currency.symbol.length > 1 && !currency.symbol.endsWith('$') ? ' ' : '';
  const hasDecimals = Math.abs(amount % 1) > 0.001 || amount === 0;
  const formattedNumber = amount.toLocaleString(undefined, {
    minimumFractionDigits: hasDecimals && currency.code !== 'JPY' && currency.code !== 'KRW' && currency.code !== 'VND' ? 2 : 0,
    maximumFractionDigits: currency.code === 'JPY' || currency.code === 'KRW' || currency.code === 'VND' ? 0 : 2
  });
  return `${currency.symbol}${sep}${formattedNumber}`;
}

type FeatureInfoKey = 'gigs' | 'seekers' | 'referrals' | 'market' | 'profile' | 'notifications' | 'settings';

interface FeatureInfoDetails {
  key: FeatureInfoKey;
  badge: string;
  title: string;
  accentColor: string;
  bgTint: string;
  description: string;
  highlights: string[];
}

const FEATURE_INFO_MAP: Record<FeatureInfoKey, FeatureInfoDetails> = {
  gigs: {
    key: 'gigs',
    badge: 'Live Map',
    title: 'GiGs Map & Live Navigation',
    accentColor: '#2563eb',
    bgTint: '#eff6ff',
    description: 'Explore online service providers and Market items for sale around your current location or any searched city in real time.',
    highlights: [
      'Service and Market pins automatically space apart without overlapping and resize cleanly as you zoom.',
      'Tap any green Market pin to preview its photo slideshow, view full-screen images, edit/delete your own listing, or request a viewing/purchase.',
      'Search any location to inspect available services and items there, or start turn-by-turn live road navigation with ETA & voice alerts.'
    ]
  },
  seekers: {
    key: 'seekers',
    badge: 'Services',
    title: 'Seekers & Nearby Trades',
    accentColor: '#2563eb',
    bgTint: '#dbeafe',
    description: 'Find verified, online trade professionals within your chosen miles distance and hire them straight to your location.',
    highlights: [
      'Filter nearby online services by your custom miles radius (2 to 500 miles) or search by trade, name, or location.',
      'Open any provider profile to see ratings, completed gigs, and contact details, or hire them for live GPS tracking.',
      'Add your own trade services and toggle them online or offline anytime.'
    ]
  },
  referrals: {
    key: 'referrals',
    badge: 'Network & Profit',
    title: 'Referrals & Subscription Profit',
    accentColor: '#7c3aed',
    bgTint: '#ede9fe',
    description: 'Grow your trusted community network with your personal invite link, verify new members, and track your Subscription Total Profit balance.',
    highlights: [
      'Copy or share your personal referral invite link across WhatsApp, Facebook, X, LinkedIn, Telegram, or Email.',
      'Inspect each joined referral’s face selfie and ID documents in full screen before approving, rejecting, or freezing their account.',
      'Track your live Subscription Total Profit balance earned from your approved active referrals in your local currency.'
    ]
  },
  market: {
    key: 'market',
    badge: 'Buy & Sell',
    title: 'Market Items & Slideshows',
    accentColor: '#059669',
    bgTint: '#d1fae5',
    description: 'Browse and post tools, materials, vehicles, electronics, and supplies for sale in a clean 2-column card layout.',
    highlights: [
      'Post items with up to 4 photos, local country currency pricing, and a pinned map location.',
      'Click item photos to open full-screen zoomable slideshows or jump straight to the listing slideshow on the map.',
      'Arrange viewings or request to buy items, and edit or delete your own listings anytime from Market or the Map.'
    ]
  },
  profile: {
    key: 'profile',
    badge: 'Identity & Account',
    title: 'Verified Profile & Services',
    accentColor: '#0f172a',
    bgTint: '#f1f5f9',
    description: 'Manage your sign-in account, face selfie & ID verification, personal details, and your own posted trade services.',
    highlights: [
      'Complete identity verification with a live face selfie and ID document upload for trusted community access.',
      'Update your location and contact details with automatic country currency detection.',
      'Open Settings in the top corner to manage sound effects, notification filters, bell chime, and account controls.'
    ]
  },
  notifications: {
    key: 'notifications',
    badge: 'Live Alerts',
    title: 'Notifications Bell & Feed',
    accentColor: '#d97706',
    bgTint: '#fef3c7',
    description: 'Stay updated with glowing bell alerts and optional chimes whenever new services or market items are posted.',
    highlights: [
      'Tap any notification to jump directly to the service profile or item slideshow on the map.',
      'Mark messages as read, remove individual alerts, or clear all notification messages at once.',
      'Customize whether you receive service alerts, item alerts, and bell chime sound in Settings.'
    ]
  },
  settings: {
    key: 'settings',
    badge: 'Preferences',
    title: 'App Settings & Preferences',
    accentColor: '#2563eb',
    bgTint: '#eff6ff',
    description: 'Control app audio, notification filters, account status, and view your automatically locked country currency.',
    highlights: [
      'Turn button click sounds, post notifications, or the notification bell chime on or off anytime.',
      'Choose which post types appear in your bell feed (Latest Services and/or Latest Items).',
      'View your automatically locked country currency assigned from your location, or disable/enable your account anytime.'
    ]
  }
};

const MARKET_ITEM_CATEGORIES = [
  'Tools & Equipment',
  'Building Materials',
  'Vehicles & Trailers',
  'Home & Garden',
  'Electronics & Appliances',
  'Safety Gear & Supplies',
  'Other Market Item'
];

interface HireRequest {
  id: string;
  requestKind?: 'hire' | 'gig_application' | 'market_buy';
  serviceId: string;
  serviceName: string;
  serviceTrade?: string;
  serviceProviderId: string;
  serviceProviderLogo?: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientSelfieUrl?: string;
  clientLat: number;
  clientLng: number;
  destination: string;
  serviceLat: number;
  serviceLng: number;
  status: 'pending' | 'accepted' | 'declined' | 'in_progress' | 'completed' | 'cancelled';
  cancelReason?: string;
  cancelledBy?: 'user' | 'service';
  cancelNotified?: boolean;
  serviceNotified?: boolean;
  rating?: number;
  ratingComment?: string;
  createdAt: string;
  updatedAt: string;
}

const CLIENT_CANCEL_SUGGESTIONS = [
  'Found alternative assistance',
  'Emergency / Plans changed',
  'Service taking too long to arrive',
  'Accidentally requested service',
  'Incorrect location or address provided'
];

const SERVICE_CANCEL_SUGGESTIONS = [
  'Vehicle breakdown / Severe traffic',
  'Tools or equipment unavailable',
  'Emergency callout conflict',
  'Cannot reach client destination',
  'Severe weather / Safety concerns'
];

interface ReferralIdDocument {
  name: string;
  fileType: string;
  dataUrl: string;
}

interface ReferralJoin {
  id: string;
  referrerId: string;
  referrerName?: string;
  originalReferrerId?: string;
  originalReferrerEmail?: string;
  originalReferrerName?: string;
  referredUserId: string;
  referredName?: string;
  referredEmail: string;
  referredLocation?: string;
  referredContact?: string;
  selfieUrl: string;
  idDocuments: ReferralIdDocument[];
  status: 'pending' | 'approved' | 'rejected' | 'frozen';
  rejectionReason?: string;
  frozenReason?: string;
  reviewedAt?: string;
  warnedAt?: string;
  warningDeadlineAt?: string;
  routedToMainAdmin?: boolean;
  routedToMainAdminAt?: string;
  forfeitedFromReferrerId?: string;
  forfeitReason?: string;
  slaPenalizedAt?: string;
  createdAt: string;
  paymentProofDocuments?: ReferralIdDocument[];
  paymentProofStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  paymentProofRejectionReason?: string;
  referrerBankDetails?: BankTransferDetails;
  resubmittedAt?: string;
  resubmissionCount?: number;
  resubmittedItem?: 'selfie' | 'id_documents' | 'both';
  previousRejectionReason?: string;
  selfieStatus?: 'pending' | 'approved' | 'rejected';
  idStatus?: 'pending' | 'approved' | 'rejected';
}

function inferReferralRejectTarget(reason?: string): 'selfie' | 'id' | 'both' {
  const lower = String(reason || '').toLowerCase();
  if (!lower) return 'both';
  const mentionsSelfie = /\b(selfie|face|portrait|headshot)\b/.test(lower);
  const mentionsId = /\b(id|document|passport|license|licence|expired|cropped|unreadable|card|pdf)\b/.test(lower);
  if (mentionsSelfie && mentionsId) return 'both';
  if (mentionsSelfie) return 'selfie';
  if (mentionsId) return 'id';
  return 'both';
}

function resolveReferralItemStatuses(record: ReferralJoin | null | undefined): {
  selfieStatus: 'pending' | 'approved' | 'rejected';
  idStatus: 'pending' | 'approved' | 'rejected';
} {
  if (!record) return { selfieStatus: 'pending', idStatus: 'pending' };
  const overall = String(record.status || '').trim().toLowerCase();
  if (overall === 'approved') {
    return { selfieStatus: 'approved', idStatus: 'approved' };
  }
  const hasExplicitSelfie = record.selfieStatus === 'pending' || record.selfieStatus === 'approved' || record.selfieStatus === 'rejected';
  const hasExplicitId = record.idStatus === 'pending' || record.idStatus === 'approved' || record.idStatus === 'rejected';
  if (hasExplicitSelfie && hasExplicitId) {
    return { selfieStatus: record.selfieStatus!, idStatus: record.idStatus! };
  }
  if (overall === 'rejected') {
    const inferred = inferReferralRejectTarget(record.rejectionReason);
    const fallbackSelfie: 'approved' | 'rejected' = inferred === 'id' ? 'approved' : 'rejected';
    const fallbackId: 'approved' | 'rejected' = inferred === 'selfie' ? 'approved' : 'rejected';
    return {
      selfieStatus: hasExplicitSelfie ? record.selfieStatus! : fallbackSelfie,
      idStatus: hasExplicitId ? record.idStatus! : fallbackId,
    };
  }
  return {
    selfieStatus: hasExplicitSelfie ? record.selfieStatus! : 'pending',
    idStatus: hasExplicitId ? record.idStatus! : 'pending',
  };
}

const DEFAULT_BANK_DETAILS: BankTransferDetails = {
  bankName: 'NewGiGs Trust Bank',
  accountHolder: 'NewGiGs Referral Payouts',
  accountNumber: '1049283746',
  routingOrBranchCode: '250-655',
  paymentReference: 'SUB-REFERRAL-FEE'
};

const MAIN_ADMIN_EMAIL = 'lucihanomatthews@gmail.com';
const MAIN_ADMIN_DISPLAY_NAME = 'Admin office';
const MAIN_ADMIN_DISPLAY_EMAIL = MAIN_ADMIN_DISPLAY_NAME;
const MAIN_ADMIN_FALLBACK_REFERRER_ID = 'MAIN_ADMIN_LUCIHANOMATTHEWS';
const REFERRAL_RESPONSE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours to respond
const REFERRAL_WARNING_GRACE_MS = 5 * 60 * 60 * 1000; // 5 hours grace period after warning
const MAX_REFERRAL_WARNINGS = 3;

function isMainAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === MAIN_ADMIN_EMAIL;
}

function formatSlaRemaining(ms: number): string {
  if (ms <= 0) return 'Expired';
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours <= 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}

const REFERRAL_REJECT_SUGGESTIONS = [
  'Face selfie is blurry or unclear',
  'Face selfie does not match ID document photo',
  'ID document is blurry or unreadable',
  'ID document is expired or invalid',
  'Incomplete or cropped ID document',
  'Duplicate or unauthorized account'
];

const REFERRAL_FREEZE_SUGGESTIONS = [
  'Temporary security review requested',
  'Suspicious activity detected on account',
  'Pending re-verification of ID documents',
  'Policy violation under investigation'
];

function extractReferrerId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('?ref=')) {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://example.com/${trimmed.replace(/^\?/, '?')}`);
      const refParam = parsed.searchParams.get('ref')?.trim() || '';
      return /^[a-zA-Z0-9_-]{1,128}$/.test(refParam) ? refParam : '';
    }
  } catch {
    // Fallback to raw ID check below
  }
  return /^[a-zA-Z0-9_-]{1,128}$/.test(trimmed) ? trimmed : '';
}

function compressImageDataUrl(dataUrl: string, maxDim = 900, quality = 0.76): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } else {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

interface BankTransferDetails {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  routingOrBranchCode: string;
  paymentReference: string;
  updatedAt?: string;
}

const EMPTY_BANK_DETAILS: BankTransferDetails = {
  bankName: '',
  accountHolder: '',
  accountNumber: '',
  routingOrBranchCode: '',
  paymentReference: ''
};

function loadCachedBankDetails(uid?: string | null): BankTransferDetails {
  try {
    const keys = uid ? [`osm_bank_transfer_details_${uid}`, 'osm_bank_transfer_details'] : ['osm_bank_transfer_details'];
    for (const k of keys) {
      const saved = localStorage.getItem(k);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          bankName: String(parsed.bankName || ''),
          accountHolder: String(parsed.accountHolder || ''),
          accountNumber: String(parsed.accountNumber || ''),
          routingOrBranchCode: String(parsed.routingOrBranchCode || ''),
          paymentReference: String(parsed.paymentReference || ''),
          updatedAt: parsed.updatedAt ? String(parsed.updatedAt) : undefined
        };
      }
    }
  } catch {}
  return { ...EMPTY_BANK_DETAILS };
}

interface UserWarningRecord {
  id: string;
  referralId: string;
  referredName: string;
  reason: string;
  issuedAt: string;
}

interface UserProfile {
  email: string;
  name: string;
  surname: string;
  location: string;
  contact: string;
  selfieUrl: string | null;
  idDocumentUploaded: boolean;
  isVerified: boolean;
  isLocked: boolean;
  referredBy?: string;
  countryCode?: string;
  countryName?: string;
  currencyCode?: string;
  notificationsEnabled?: boolean;
  notifyServicesEnabled?: boolean;
  notifyItemsEnabled?: boolean;
  notificationSoundEnabled?: boolean;
  gigBellSoundEnabled?: boolean;
  nearbyMilesRadius?: number;
  accountDisabled?: boolean;
  accountDisabledAt?: string;
  warningCount?: number;
  warningsHistory?: UserWarningRecord[];
  isFrozen?: boolean;
  frozenAt?: string;
  frozenReason?: string;
  acceptedTermsAt?: string;
  bankTransferDetails?: BankTransferDetails;
}

const WORK_TRADES = [
  'Appliance Repair',
  'Auto Mechanic',
  'Babysitting',
  'Bartender',
  'Carpentry',
  'Catering',
  'Chef',
  'Cleaning',
  'Construction',
  'Delivery',
  'DJ & Music',
  'Dog Walking',
  'Driving',
  'Electrical',
  'Event Setup',
  'Gardening',
  'General Laborer',
  'Hair & Beauty',
  'Handyman',
  'House Sitting',
  'HVAC Repair',
  'IT Support',
  'Landscaping',
  'Laundry & Ironing',
  'Locksmith',
  'Massage Therapy',
  'Movers',
  'Nanny',
  'Painting',
  'Personal Trainer',
  'Pest Control',
  'Pet Grooming',
  'Photography',
  'Plumbing',
  'Pool Cleaning',
  'Roofing',
  'Security',
  'Snow Removal',
  'Tailoring',
  'Tutor',
  'Watering',
  'Welding',
  'Window Washing'
];

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const serviceMarkersRef = useRef<{ [key: string]: L.Marker }>({});
  const marketMarkersRef = useRef<{ [key: string]: L.Marker }>({});
  const searchAreaMarkerRef = useRef<L.Marker | null>(null);
  const pendingMapFocusRef = useRef<[number, number] | null>(null);
  const updateAllMapMarkersRef = useRef<() => void>(() => {});

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const [activeTab, setActiveTab] = useState<'seekers' | 'referrals' | 'gigs' | 'market' | 'profile'>('profile');
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [splashFadingOut, setSplashFadingOut] = useState(false);
  const [splashWallpaperError, setSplashWallpaperError] = useState(false);
  const [showTrustBoard, setShowTrustBoard] = useState(false);
  const isVerifiedSessionRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // Browser Route tracking for public legal pages (/privacy, /terms)
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      if (p === '/privacy' || p === '/privacy/') return '/privacy';
      if (p === '/terms' || p === '/terms/') return '/terms';
    }
    return '/';
  });

  const navigateToRoute = (path: string) => {
    if (typeof window !== 'undefined') {
      if (path === '/') {
        window.history.pushState({}, '', window.location.search || '/');
      } else {
        window.history.pushState({}, '', path);
      }
    }
    setCurrentRoute(path);
  };

  useEffect(() => {
    const handlePopState = () => {
      if (typeof window !== 'undefined') {
        const p = window.location.pathname.toLowerCase();
        if (p === '/privacy' || p === '/privacy/') {
          setCurrentRoute('/privacy');
        } else if (p === '/terms' || p === '/terms/') {
          setCurrentRoute('/terms');
        } else {
          setCurrentRoute('/');
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setSplashFadingOut(true);
    }, 4550);
    const hideTimer = setTimeout(() => {
      setShowLaunchSplash(false);
      // Skip the Trust Board for returning already-verified users so Welcome Back shows immediately
      if (!isVerifiedSessionRef.current) {
        setShowTrustBoard(true);
      }
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.invalidateSize();
        } catch {}
      }
    }, 5000);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);
  
  const [seekersQuery, setSeekersQuery] = useState('');
  const [isSearchingSeekers, setIsSearchingSeekers] = useState(false);
  
  const [services, setServices] = useState<ServiceItem[]>([]);

  // Referrals & Market State
  const [marketListings, setMarketListings] = useState<MarketListing[]>([]);
  const [referralsQuery, setReferralsQuery] = useState('');
  const [isSearchingReferrals, setIsSearchingReferrals] = useState(false);
  const [marketQuery, setMarketQuery] = useState('');
  const [isSearchingMarket, setIsSearchingMarket] = useState(false);
  const [marketModalOpen, setMarketModalOpen] = useState(false);
  const [editingMarketListing, setEditingMarketListing] = useState<MarketListing | null>(null);
  const [marketListingToDelete, setMarketListingToDelete] = useState<MarketListing | null>(null);
  const [isDeletingMarketListing, setIsDeletingMarketListing] = useState(false);
  const [selectedMarketListing, setSelectedMarketListing] = useState<MarketListing | null>(null);
  const [marketTitle, setMarketTitle] = useState('');
  const [marketCategory, setMarketCategory] = useState('Tools & Equipment');
  const [marketPriceOrReward, setMarketPriceOrReward] = useState('');
  const [marketDescription, setMarketDescription] = useState('');
  const [marketLocation, setMarketLocation] = useState('');
  const [marketContact, setMarketContact] = useState('');
  const [marketImages, setMarketImages] = useState<string[]>([]);
  const [marketLat, setMarketLat] = useState<number | null>(null);
  const [marketLng, setMarketLng] = useState<number | null>(null);
  const [marketLocationSuggestions, setMarketLocationSuggestions] = useState<any[]>([]);
  const [isLoadingMarketLocationSuggestions, setIsLoadingMarketLocationSuggestions] = useState(false);
  const [marketLocationInputFocused, setMarketLocationInputFocused] = useState(false);
  const [marketLocationSearchPerformed, setMarketLocationSearchPerformed] = useState(false);
  const marketLocationDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const marketLocationAbortRef = useRef<AbortController | null>(null);
  const marketLocationCacheRef = useRef<Record<string, any[]>>({});

  // Purchased Item Removal Confirmation Pop-up State
  const [purchasedItemRemovalModal, setPurchasedItemRemovalModal] = useState<{
    listingId: string;
    itemTitle: string;
    image?: string;
    price?: string;
    buyerName?: string;
  } | null>(null);
  const [isRemovingPurchasedItem, setIsRemovingPurchasedItem] = useState(false);
  const dismissedPurchasedRemovalIdsRef = useRef<Set<string>>(new Set());

  const [isAutoDetectingMarketLoc, setIsAutoDetectingMarketLoc] = useState(false);
  const [isSavingMarket, setIsSavingMarket] = useState(false);
  const [marketCongratModalOpen, setMarketCongratModalOpen] = useState(false);
  const [marketCongratData, setMarketCongratData] = useState<MarketListing | null>(null);

  // Market Slideshow & Viewing / Buy Request States
  const [boardSlideIndex, setBoardSlideIndex] = useState(0);
  const [focusedMapMarketItem, setFocusedMapMarketItem] = useState<MarketListing | null>(null);
  const [mapSlideIndex, setMapSlideIndex] = useState(0);
  const [incomingMarketRequests, setIncomingMarketRequests] = useState<MarketRequest[]>([]);
  const [sentMarketRequests, setSentMarketRequests] = useState<MarketRequest[]>([]);
  const [activeOwnerMarketPopup, setActiveOwnerMarketPopup] = useState<MarketRequest | null>(null);
  const [ownerPopupReplyInput, setOwnerPopupReplyInput] = useState('');
  const [isRespondingMarketRequest, setIsRespondingMarketRequest] = useState(false);
  const [activeBuyerMarketAlert, setActiveBuyerMarketAlert] = useState<MarketRequest | null>(null);
  const [marketRequestsDrawerOpen, setMarketRequestsDrawerOpen] = useState(false);
  const [marketRequestModal, setMarketRequestModal] = useState<{ item: MarketListing; mode: 'viewing' | 'buy' } | null>(null);
  const [marketReqPreferredTime, setMarketReqPreferredTime] = useState('');
  const [marketReqMessage, setMarketReqMessage] = useState('');
  const [isSendingMarketRequest, setIsSendingMarketRequest] = useState(false);
  const [viewingBuyerProfile, setViewingBuyerProfile] = useState<{
    buyerId: string;
    name: string;
    surname?: string;
    email: string;
    contact?: string;
    location?: string;
    selfieUrl?: string | null;
    isVerified?: boolean;
    countryName?: string;
    currencyCode?: string;
  } | null>(null);
  const [isLoadingBuyerProfile, setIsLoadingBuyerProfile] = useState(false);
  const dismissedOwnerMarketPopupIdsRef = useRef<Set<string>>(new Set());
  const ackedBuyerMarketAlertIdsRef = useRef<Set<string>>(new Set());
  const alertedOwnerMarketReqIdsRef = useRef<Set<string>>(new Set());

  // User Session & Verification Profile State
  const [userProfile, setUserProfile] = useState<UserProfile>({
    email: '',
    name: '',
    surname: '',
    location: '',
    contact: '',
    selfieUrl: null,
    idDocumentUploaded: false,
    isVerified: false,
    isLocked: false
  });

  // Auth / Verification flow steps: 'signin' | 'verify_selfie' | 'verify_id' | 'verified_profile'
  const [authStep, setAuthStep] = useState<'signin' | 'verify_selfie' | 'verify_id' | 'verified_profile'>('signin');
  const [currentUid, setCurrentUid] = useState<string | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [registrationGateNotice, setRegistrationGateNotice] = useState('');
  const hasAutoRoutedRegisteredRef = useRef(false);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraErrorMessage, setCameraErrorMessage] = useState('');
  const [tempSelfie, setTempSelfie] = useState<string | null>(null);
  const [idFileName, setIdFileName] = useState('');
  const [uploadedIdDocs, setUploadedIdDocs] = useState<ReferralIdDocument[]>([]);
  const [resubmitMode, setResubmitMode] = useState<'none' | 'selfie' | 'id' | 'both'>('none');
  const [isResubmittingVerification, setIsResubmittingVerification] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('register');

  // Referral invite link & joined referral review state
  const [invitedByUid, setInvitedByUid] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlRef = new URLSearchParams(window.location.search).get('ref');
      const extracted = extractReferrerId(urlRef || '');
      if (extracted) {
        localStorage.setItem('osm_pending_referrer_uid', extracted);
        return extracted;
      }
      return localStorage.getItem('osm_pending_referrer_uid') || '';
    }
    return '';
  });
  const [manualReferralInput, setManualReferralInput] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlRef = new URLSearchParams(window.location.search).get('ref');
      const extracted = extractReferrerId(urlRef || '');
      return extracted || localStorage.getItem('osm_pending_referrer_uid') || '';
    }
    return '';
  });
  const [joinedReferrals, setJoinedReferrals] = useState<ReferralJoin[]>([]);
  const [myReferralRecord, setMyReferralRecord] = useState<ReferralJoin | null>(null);
  const [referralStatusFilter, setReferralStatusFilter] = useState<'all' | 'escalated' | 'pending' | 'approved' | 'rejected' | 'frozen'>('all');
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [customSubMonthlyFee, setCustomSubMonthlyFee] = useState<number>(() => {
    const saved = localStorage.getItem('osm_custom_sub_fee');
    return saved ? parseFloat(saved) : 0;
  });
  const [subscriptionFeeModalOpen, setSubscriptionFeeModalOpen] = useState(false);
  const [tempFeeInput, setTempFeeInput] = useState('');
  const [referralTrialDays, setReferralTrialDays] = useState<number>(() => {
    const saved = localStorage.getItem('osm_referral_trial_days');
    if (saved !== null) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 365) return parsed;
    }
    return 30;
  });
  const [tempTrialDaysInput, setTempTrialDaysInput] = useState<string>(() => {
    const saved = localStorage.getItem('osm_referral_trial_days');
    return saved !== null ? saved : '30';
  });
  const [trialDaysSavedFeedback, setTrialDaysSavedFeedback] = useState(false);
  const [referralLinkHidden, setReferralLinkHidden] = useState<boolean>(() => localStorage.getItem('osm_ref_link_hidden') === 'true');
  const [referralsMenuOpen, setReferralsMenuOpen] = useState(false);
  const [referralsPhoneSubView, setReferralsPhoneSubView] = useState<'grid' | 'invite' | 'profit' | 'standing' | 'safety' | 'trial' | 'bank'>('grid');
  const [bankTransferDetails, setBankTransferDetails] = useState<BankTransferDetails>(() => loadCachedBankDetails());
  const [bankForm, setBankForm] = useState<BankTransferDetails>(() => loadCachedBankDetails());
  const [isSavingBankDetails, setIsSavingBankDetails] = useState(false);
  const [bankSavedFeedback, setBankSavedFeedback] = useState(false);
  const [copiedBankDetails, setCopiedBankDetails] = useState(false);
  const [referrerBankDetails, setReferrerBankDetails] = useState<BankTransferDetails | null>(null);
  const [isLoadingReferrerBank, setIsLoadingReferrerBank] = useState(false);
  const [paymentProofFiles, setPaymentProofFiles] = useState<ReferralIdDocument[]>([]);
  const [isSubmittingPaymentProof, setIsSubmittingPaymentProof] = useState(false);
  const [paymentProofCongratModalOpen, setPaymentProofCongratModalOpen] = useState(false);

  const handleSaveBankTransferDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized: BankTransferDetails = {
      bankName: (bankForm.bankName || '').trim().slice(0, 128),
      accountHolder: (bankForm.accountHolder || '').trim().slice(0, 128),
      accountNumber: (bankForm.accountNumber || '').trim().slice(0, 64),
      routingOrBranchCode: (bankForm.routingOrBranchCode || '').trim().slice(0, 64),
      paymentReference: (bankForm.paymentReference || '').trim().slice(0, 200),
      updatedAt: new Date().toISOString()
    };
    if (!sanitized.bankName || !sanitized.accountHolder || !sanitized.accountNumber) {
      return;
    }
    setIsSavingBankDetails(true);
    setBankSavedFeedback(false);
    setBankTransferDetails(sanitized);
    setBankForm(sanitized);
    try {
      const uid = auth.currentUser?.uid || currentUid;
      localStorage.setItem('osm_bank_transfer_details', JSON.stringify(sanitized));
      if (uid) {
        localStorage.setItem(`osm_bank_transfer_details_${uid}`, JSON.stringify(sanitized));
      }
    } catch {}

    setUserProfile(prev => ({ ...prev, bankTransferDetails: sanitized }));
    if (auth.currentUser) {
      try {
        await setDoc(doc(db, 'users', auth.currentUser.uid), {
          email: userProfile.email || auth.currentUser.email || '',
          bankTransferDetails: sanitized
        }, { merge: true });
      } catch (err) {
        console.warn('Could not sync bank transfer details to database:', err);
      }
    }
    setIsSavingBankDetails(false);
    setBankSavedFeedback(true);
  };

  const handleCopyBankDetails = async (details: BankTransferDetails) => {
    const lines = [
      `Bank: ${details.bankName}`,
      `Account Holder: ${details.accountHolder}`,
      `Account Number / IBAN: ${details.accountNumber}`,
      details.routingOrBranchCode ? `Branch / Routing / SWIFT: ${details.routingOrBranchCode}` : '',
      details.paymentReference ? `Reference: ${details.paymentReference}` : ''
    ].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedBankDetails(true);
      setTimeout(() => setCopiedBankDetails(false), 2000);
    } catch {}
  };

  const handleDownloadFile = (dataUrl: string, fileName: string) => {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      alert('Unable to download file.');
    }
  };

  const getSubscriptionCountdown = (createdAt?: string) => {
    if (referralTrialDays <= 0) return '0d Trial (Active Sub)';
    const start = createdAt ? new Date(createdAt).getTime() : Date.now() - 86400000;
    const expiry = start + (referralTrialDays * 24 * 60 * 60 * 1000);
    const diff = expiry - Date.now();
    if (diff <= 0) return 'Trial Ended / Renewal Due';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${days}d ${hours}h ${mins}m remaining`;
  };
  const [selectedReferralReview, setSelectedReferralReview] = useState<ReferralJoin | null>(null);
  const [focusedAttachment, setFocusedAttachment] = useState<{ label: string; fileType: string; dataUrl: string } | null>(null);
  const [attachmentZoom, setAttachmentZoom] = useState(1);
  const [rejectReasonMode, setRejectReasonMode] = useState(false);
  const [referralRejectReason, setReferralRejectReason] = useState('');
  const [referralRejectTarget, setReferralRejectTarget] = useState<'selfie' | 'id' | 'both'>('both');
  const [freezeReasonMode, setFreezeReasonMode] = useState(false);
  const [referralFreezeReason, setReferralFreezeReason] = useState('');
  const [isSubmittingReferralDecision, setIsSubmittingReferralDecision] = useState(false);
  const [referralApprovedCongratModalOpen, setReferralApprovedCongratModalOpen] = useState(false);
  const [referralApprovedCongratData, setReferralApprovedCongratData] = useState<ReferralJoin | null>(null);
  const shownApprovalSignatureRef = useRef<string | null>(null);

  const playCelebrationChime = () => {
    if (!soundEnabledRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startAt = ctx.currentTime + idx * 0.08;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.11, startAt);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.23);
      });
    } catch {
      // Ignore audio autoplay errors
    }
  };

  const dismissReferralApprovedCongrat = (openProfileTab = false) => {
    if (currentUid && referralApprovedCongratData) {
      const sig = referralApprovedCongratData.reviewedAt || referralApprovedCongratData.createdAt || 'approved';
      try {
        localStorage.setItem(`osm_referral_approved_ack_${currentUid}`, sig);
      } catch {}
    }
    setReferralApprovedCongratModalOpen(false);
    setReferralApprovedCongratData(null);
    if (openProfileTab) {
      setActiveTab('profile');
    }
  };
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsSubView, setSettingsSubView] = useState<'grid' | 'sounds' | 'notifications' | 'currency' | 'account'>('grid');
  const [confirmDisableAccount, setConfirmDisableAccount] = useState(false);
  const [isUpdatingAccountStatus, setIsUpdatingAccountStatus] = useState(false);
  const [seekersMilesOpen, setSeekersMilesOpen] = useState(false);
  const [gigsMilesOpen, setGigsMilesOpen] = useState(false);
  useEffect(() => {
    if (settingsModalOpen) {
      setSettingsSubView('grid');
      setConfirmDisableAccount(false);
    }
  }, [settingsModalOpen]);
  const [userCountryCode, setUserCountryCode] = useState<string>(() => detectInitialCountryCode());
  const [detectedCountryName, setDetectedCountryName] = useState<string>(() => localStorage.getItem('osm_user_country_name') || '');
  const [isDetectingCountry, setIsDetectingCountry] = useState(false);
  const hasReverseGeocodedGpsRef = useRef(false);
  const activeCurrency = getCurrencyForCountryCode(userCountryCode, detectedCountryName);

  const applyDetectedCountry = async (countryCodeRaw: string, countryNameRaw?: string, isManualSelection = false) => {
    const codeUpper = (countryCodeRaw || '').trim().toUpperCase();
    if (!codeUpper) return;
    const mapped = getCurrencyForCountryCode(codeUpper, countryNameRaw);
    setUserCountryCode(mapped.countryCode);
    setDetectedCountryName(mapped.countryName);
    try {
      localStorage.setItem('osm_user_country_code', mapped.countryCode);
      localStorage.setItem('osm_user_country_name', mapped.countryName);
      localStorage.removeItem('osm_currency_manual');
    } catch {}
    setUserProfile(prev => ({
      ...prev,
      countryCode: mapped.countryCode,
      countryName: mapped.countryName,
      currencyCode: mapped.code
    }));
    if (auth.currentUser) {
      try {
        await setDoc(doc(db, 'users', auth.currentUser.uid), {
          countryCode: mapped.countryCode,
          countryName: mapped.countryName,
          currencyCode: mapped.code
        }, { merge: true });
      } catch (err) {
        console.warn('Could not sync country currency to profile:', err);
      }
    }
  };

  const handleAutoDetectCountryCurrency = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setIsDetectingCountry(true);
    try {
      localStorage.removeItem('osm_currency_manual');
    } catch {}
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&addressdetails=1`);
          const data = await res.json();
          const cCode = data?.address?.country_code;
          const cName = data?.address?.country;
          if (cCode) {
            await applyDetectedCountry(cCode, cName);
          } else {
            alert('Could not determine country from current GPS location. Currency remains ' + activeCurrency.code + '.');
          }
        } catch {
          alert('Failed to detect country from network. Currency remains ' + activeCurrency.code + '.');
        } finally {
          setIsDetectingCountry(false);
        }
      },
      () => {
        alert('Unable to access your GPS location. Please ensure location services are enabled.');
        setIsDetectingCountry(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_locator_sound_enabled');
    return saved !== null ? saved === 'true' : true;
  });

  // Notifications & Nearby Miles Preferences
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_notifications_enabled');
    return saved !== null ? saved === 'true' : true;
  });
  const [notifyServicesEnabled, setNotifyServicesEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_notify_services');
    return saved !== null ? saved === 'true' : true;
  });
  const [notifyItemsEnabled, setNotifyItemsEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_notify_items');
    return saved !== null ? saved === 'true' : true;
  });
  const [notificationSoundEnabled, setNotificationSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_notification_sound_enabled');
    return saved !== null ? saved === 'true' : true;
  });
  const [gigBellSoundEnabled, setGigBellSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_gig_bell_sound_enabled');
    return saved !== null ? saved === 'true' : true;
  });
  const [nearbyMilesRadius, setNearbyMilesRadius] = useState<number>(() => {
    const saved = parseFloat(localStorage.getItem('osm_nearby_miles') || '');
    return isFinite(saved) && saved > 0 ? saved : 10;
  });
  const [customMilesInput, setCustomMilesInput] = useState<string>(() => {
    const saved = parseFloat(localStorage.getItem('osm_nearby_miles') || '');
    return isFinite(saved) && saved > 0 ? String(saved) : '10';
  });
  const [notificationsModalOpen, setNotificationsModalOpen] = useState(false);
  const [postNotifications, setPostNotifications] = useState<PostNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('osm_read_notif_ids');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [clearedNotifIds, setClearedNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('osm_cleared_notif_ids');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [bellRinging, setBellRinging] = useState(false);

  // Full-Screen Item Photo Viewer & Feature Info Modal States
  const [fullScreenItemViewer, setFullScreenItemViewer] = useState<{
    images: string[];
    index: number;
    title: string;
    price?: string;
  } | null>(null);
  const [fullScreenItemZoom, setFullScreenItemZoom] = useState<number>(1);
  const [activeFeatureInfo, setActiveFeatureInfo] = useState<FeatureInfoKey | null>(null);

  // Location Search Prompt & Area Filter States
  const [searchedLocationPrompt, setSearchedLocationPrompt] = useState<{
    lat: number;
    lng: number;
    shortName: string;
    fullName: string;
  } | null>(null);
  const [searchedAreaFilter, setSearchedAreaFilter] = useState<{
    lat: number;
    lng: number;
    shortName: string;
    fullName: string;
  } | null>(null);
  const [searchedLocationResultsOpen, setSearchedLocationResultsOpen] = useState(false);
  const [searchedResultsTab, setSearchedResultsTab] = useState<'all' | 'services' | 'market'>('all');

  const playClickSound = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(750, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1150, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch {
      // Audio autoplay restrictions fallback
    }
  };

  const soundEnabledRef = useRef<boolean>(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const notificationsEnabledRef = useRef<boolean>(notificationsEnabled);
  const notifyServicesEnabledRef = useRef<boolean>(notifyServicesEnabled);
  const notifyItemsEnabledRef = useRef<boolean>(notifyItemsEnabled);
  const notificationSoundEnabledRef = useRef<boolean>(notificationSoundEnabled);
  const gigBellSoundEnabledRef = useRef<boolean>(gigBellSoundEnabled);
  const servicesSnapInitRef = useRef<boolean>(false);
  const knownServiceIdsRef = useRef<Set<string>>(new Set());
  const marketSnapInitRef = useRef<boolean>(false);
  const knownMarketIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
    notifyServicesEnabledRef.current = notifyServicesEnabled;
    notifyItemsEnabledRef.current = notifyItemsEnabled;
    notificationSoundEnabledRef.current = notificationSoundEnabled;
    gigBellSoundEnabledRef.current = gigBellSoundEnabled;
  }, [notificationsEnabled, notifyServicesEnabled, notifyItemsEnabled, notificationSoundEnabled, gigBellSoundEnabled]);

  const hireBellAudioCtxRef = useRef<AudioContext | null>(null);

  const getOrCreateAudioCtx = (): AudioContext | null => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!hireBellAudioCtxRef.current || hireBellAudioCtxRef.current.state === 'closed') {
        hireBellAudioCtxRef.current = new AudioCtx();
      }
      if (hireBellAudioCtxRef.current.state === 'suspended') {
        hireBellAudioCtxRef.current.resume().catch(() => {});
      }
      return hireBellAudioCtxRef.current;
    } catch {
      return null;
    }
  };

  // Unlock Web Audio on first user interaction so loud incoming hire bells play reliably
  useEffect(() => {
    const unlockAudio = () => {
      getOrCreateAudioCtx();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const playLoudHireRequestBell = () => {
    if (!gigBellSoundEnabledRef.current || !soundEnabledRef.current) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([220, 90, 220]);
      }
    } catch {}
    try {
      const ctx = getOrCreateAudioCtx();
      if (!ctx) return;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(10, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.95, ctx.currentTime);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Authentic cast-brass bell inharmonic partial ratios (higher partials decay faster)
      const partials: Array<{ ratio: number; amp: number; decay: number; detuneHz: number }> = [
        { ratio: 1.0, amp: 0.42, decay: 1.75, detuneHz: 0 },
        { ratio: 1.0, amp: 0.22, decay: 1.65, detuneHz: 2.2 },
        { ratio: 1.504, amp: 0.24, decay: 1.3, detuneHz: -1.4 },
        { ratio: 2.0, amp: 0.34, decay: 1.15, detuneHz: 0 },
        { ratio: 2.0, amp: 0.16, decay: 1.05, detuneHz: 3.1 },
        { ratio: 2.756, amp: 0.22, decay: 0.78, detuneHz: -2.0 },
        { ratio: 4.07, amp: 0.16, decay: 0.52, detuneHz: 2.5 },
        { ratio: 5.404, amp: 0.09, decay: 0.32, detuneHz: 0 }
      ];

      // Pre-generate crisp metallic striker noise burst buffer
      const noiseLen = Math.floor(ctx.sampleRate * 0.035);
      const noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        noiseData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008));
      }

      const strikeBell = (startOffset: number, baseFreq: number, intensity: number) => {
        const t0 = ctx.currentTime + startOffset;

        // Sharp clapper metallic strike impact
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuffer;
        const hpFilter = ctx.createBiquadFilter();
        hpFilter.type = 'bandpass';
        hpFilter.frequency.setValueAtTime(3600, t0);
        hpFilter.Q.setValueAtTime(1.4, t0);
        const strikeGain = ctx.createGain();
        strikeGain.gain.setValueAtTime(0.45 * intensity, t0);
        strikeGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
        noiseSrc.connect(hpFilter);
        hpFilter.connect(strikeGain);
        strikeGain.connect(compressor);
        noiseSrc.start(t0);
        noiseSrc.stop(t0 + 0.045);

        // Resonant ringing bell partials
        partials.forEach((p) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq * p.ratio + p.detuneHz, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(p.amp * intensity, t0 + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0008, t0 + p.decay);
          osc.connect(gain);
          gain.connect(compressor);
          osc.start(t0);
          osc.stop(t0 + p.decay + 0.05);
        });
      };

      // Urgent double brass bell ring (loud resonant ding-ding!)
      strikeBell(0, 987.77, 1.0);
      strikeBell(0.28, 987.77, 1.05);
    } catch {
      // Ignore autoplay errors silently
    }
  };

  const playNotificationBellSound = () => {
    if (!notificationSoundEnabledRef.current || !soundEnabledRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [0, 0.16].forEach((delay, idx) => {
        const baseFreq = idx === 0 ? 1174.66 : 1567.98;
        [1, 2].forEach((harmonic) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = harmonic === 1 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(baseFreq * harmonic, ctx.currentTime + delay);
          gain.gain.setValueAtTime(harmonic === 1 ? 0.16 : 0.05, ctx.currentTime + delay);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.42);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + delay);
          osc.stop(ctx.currentTime + delay + 0.44);
        });
      });
    } catch {
      // Audio autoplay restrictions fallback
    }
  };

  const syncPrefToDatabase = async (patch: Partial<UserProfile>) => {
    setUserProfile(prev => ({ ...prev, ...patch }));
    if (auth.currentUser) {
      try {
        const safeEmail = userProfile.email || auth.currentUser.email || 'user@app';
        await setDoc(doc(db, 'users', auth.currentUser.uid), { email: safeEmail, ...patch }, { merge: true });
      } catch (err) {
        console.warn('Could not sync preference to profile:', err);
      }
    }
  };

  const handleToggleAccountDisabled = async (disable: boolean) => {
    const uid = auth.currentUser?.uid || currentUid;
    if (!uid) return;
    setIsUpdatingAccountStatus(true);
    const disabledAt = disable ? new Date().toISOString() : '';
    const updatedProfile: UserProfile = {
      ...userProfile,
      accountDisabled: disable,
      accountDisabledAt: disabledAt
    };
    setUserProfile(updatedProfile);
    setProfileForm(updatedProfile);
    setConfirmDisableAccount(false);

    try {
      localStorage.setItem(`osm_user_profile_cache_${uid}`, JSON.stringify(updatedProfile));
    } catch {}

    try {
      const safeEmail = updatedProfile.email || auth.currentUser?.email || 'user@app';
      await setDoc(
        doc(db, 'users', uid),
        {
          email: safeEmail,
          accountDisabled: disable,
          accountDisabledAt: disabledAt
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not update account disabled state in database:', err);
    }

    try {
      const userServicesSnap = await getDocs(
        query(collection(db, 'services'), where('userId', '==', uid))
      );
      const statusPromises: Promise<void>[] = [];
      userServicesSnap.forEach((svcDoc) => {
        statusPromises.push(
          updateDoc(doc(db, 'services', svcDoc.id), {
            isOnline: !disable,
            manuallyOffline: disable
          })
        );
      });
      if (statusPromises.length > 0) {
        await Promise.all(statusPromises);
      }
    } catch (err) {
      console.warn('Could not update services status for account toggle:', err);
    }

    if (disable) {
      clearNavigationFromMap();
      setNavigationActive(false);
      setRegistrationGateNotice('Your account is currently disabled. You can re-enable it anytime below or in Settings.');
      setActiveTab('profile');
    } else {
      setRegistrationGateNotice('');
      setSuccessMessage('Your account has been re-enabled!');
      setSuccessModalOpen(true);
    }
    setIsUpdatingAccountStatus(false);
  };

  const handleToggleNotifications = (nextVal: boolean) => {
    setNotificationsEnabled(nextVal);
    try {
      localStorage.setItem('osm_notifications_enabled', String(nextVal));
    } catch {}
    syncPrefToDatabase({ notificationsEnabled: nextVal });
  };

  const handleToggleNotifyServices = (nextVal: boolean) => {
    setNotifyServicesEnabled(nextVal);
    try {
      localStorage.setItem('osm_notify_services', String(nextVal));
    } catch {}
    syncPrefToDatabase({ notifyServicesEnabled: nextVal });
  };

  const handleToggleNotifyItems = (nextVal: boolean) => {
    setNotifyItemsEnabled(nextVal);
    try {
      localStorage.setItem('osm_notify_items', String(nextVal));
    } catch {}
    syncPrefToDatabase({ notifyItemsEnabled: nextVal });
  };

  const handleToggleNotificationSound = () => {
    const nextVal = !notificationSoundEnabled;
    setNotificationSoundEnabled(nextVal);
    notificationSoundEnabledRef.current = nextVal;
    try {
      localStorage.setItem('osm_notification_sound_enabled', String(nextVal));
    } catch {}
    syncPrefToDatabase({ notificationSoundEnabled: nextVal });
    if (nextVal) {
      setTimeout(() => {
        playNotificationBellSound();
      }, 30);
    }
  };

  const handleToggleGigBellSound = () => {
    const nextVal = !gigBellSoundEnabled;
    setGigBellSoundEnabled(nextVal);
    gigBellSoundEnabledRef.current = nextVal;
    try {
      localStorage.setItem('osm_gig_bell_sound_enabled', String(nextVal));
    } catch {}
    syncPrefToDatabase({ gigBellSoundEnabled: nextVal });
    if (nextVal && soundEnabledRef.current) {
      setTimeout(() => {
        playLoudHireRequestBell();
      }, 40);
    }
  };

  const handleChangeNearbyMiles = (nextMilesRaw: number) => {
    const clamped = Math.max(0.5, Math.min(500, Math.round(nextMilesRaw * 10) / 10));
    setNearbyMilesRadius(clamped);
    setCustomMilesInput(String(clamped));
    try {
      localStorage.setItem('osm_nearby_miles', String(clamped));
    } catch {}
    syncPrefToDatabase({ nearbyMilesRadius: clamped });
  };

  const markNotifAsRead = (notifId: string) => {
    setReadNotifIds(prev => {
      if (prev.includes(notifId)) return prev;
      const next = [notifId, ...prev].slice(0, 120);
      try {
        localStorage.setItem('osm_read_notif_ids', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const markAllNotifsRead = () => {
    const allIds = postNotifications.map(n => n.id);
    setReadNotifIds(prev => {
      const merged = Array.from(new Set([...allIds, ...prev])).slice(0, 150);
      try {
        localStorage.setItem('osm_read_notif_ids', JSON.stringify(merged));
        localStorage.setItem('osm_notif_last_seen_at', new Date().toISOString());
      } catch {}
      return merged;
    });
    setBellRinging(false);
  };

  const clearSingleNotification = (notifId: string) => {
    setClearedNotifIds(prev => {
      if (prev.includes(notifId)) return prev;
      const next = [notifId, ...prev].slice(0, 200);
      try {
        localStorage.setItem('osm_cleared_notif_ids', JSON.stringify(next));
      } catch {}
      return next;
    });
    markNotifAsRead(notifId);
  };

  const clearAllNotifications = () => {
    const allIds = postNotifications.map(n => n.id);
    setClearedNotifIds(prev => {
      const merged = Array.from(new Set([...allIds, ...prev])).slice(0, 250);
      try {
        localStorage.setItem('osm_cleared_notif_ids', JSON.stringify(merged));
      } catch {}
      return merged;
    });
    setReadNotifIds(prev => {
      const merged = Array.from(new Set([...allIds, ...prev])).slice(0, 250);
      try {
        localStorage.setItem('osm_read_notif_ids', JSON.stringify(merged));
        localStorage.setItem('osm_notif_last_seen_at', new Date().toISOString());
      } catch {}
      return merged;
    });
    setBellRinging(false);
  };

  const openFullScreenItemImages = (images: string[], index: number, title: string, price?: string) => {
    if (!images || images.length === 0) return;
    setFullScreenItemZoom(1);
    setFullScreenItemViewer({
      images: images.slice(0, 4),
      index: Math.max(0, Math.min(index, images.length - 1)),
      title,
      price
    });
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  const speakLadyVoice = (phrase: string) => {
    if (!soundEnabledRef.current) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(phrase);
      const voices = window.speechSynthesis.getVoices();
      const femaleVoice = voices.find((v) =>
        /female|samantha|victoria|karen|moira|tessa|serena|zira|hazel|susan|aria|jenny|ava|allison|google uk english female|google us english/i.test(v.name)
      ) || voices.find((v) => v.lang.startsWith('en'));

      if (femaleVoice) {
        utterance.voice = femaleVoice;
      }
      utterance.lang = 'en-US';
      utterance.pitch = 1.18;
      utterance.rate = 0.98;
      utterance.volume = 1;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis unsupported or blocked
    }
  };

  const handleToggleSound = () => {
    const nextVal = !soundEnabled;
    setSoundEnabled(nextVal);
    localStorage.setItem('osm_locator_sound_enabled', String(nextVal));
    if (nextVal) {
      setTimeout(() => {
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.setValueAtTime(950, ctx.currentTime);
            gain.gain.setValueAtTime(0.12, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.08);
          }
        } catch {}
      }, 20);
    }
  };

  const [profileForm, setProfileForm] = useState<UserProfile>(userProfile);
  const [profileLocationSuggestions, setProfileLocationSuggestions] = useState<any[]>([]);
  const [isAutoDetecting, setIsAutoDetecting] = useState(false);

  // Selected Service for viewing profile
  const [selectedServiceProfile, setSelectedServiceProfile] = useState<ServiceItem | null>(null);

  const [isSatellite, setIsSatellite] = useState(true); // Start with satellite view by default
  const [userLatLng, setUserLatLng] = useState<[number, number] | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mapSearchSuggestions, setMapSearchSuggestions] = useState<any[]>([]);

  // Create / Edit / Delete Service Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<ServiceItem | null>(null);
  const [isDeletingService, setIsDeletingService] = useState(false);
  const [trade, setTrade] = useState('Construction');
  const [providerName, setProviderName] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<any[]>([]);
  const [isLoadingLocationSuggestions, setIsLoadingLocationSuggestions] = useState(false);
  const [locationSearchPerformed, setLocationSearchPerformed] = useState(false);
  const [locationSuggestionsFailed, setLocationSuggestionsFailed] = useState(false);
  const [locationInputFocused, setLocationInputFocused] = useState(false);
  const [selectedGigCoords, setSelectedGigCoords] = useState<{ lat: number; lng: number } | null>(null);
  const locationDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locationAbortRef = useRef<AbortController | null>(null);
  const locationSuggestionsCacheRef = useRef<Record<string, any[]>>({});
  const [contactInfo, setContactInfo] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createPostType, setCreatePostType] = useState<'service' | 'gig'>('gig');
  const [nearbyGigsDrawerOpen, setNearbyGigsDrawerOpen] = useState(false);
  const [nearbyGigsSearchQuery, setNearbyGigsSearchQuery] = useState('');
  const [gigsShowAll, setGigsShowAll] = useState(true);
  const [isAutoDetectingGigLoc, setIsAutoDetectingGigLoc] = useState(false);
  const [gigBudget, setGigBudget] = useState('');
  const [gigScheduledPublishAt, setGigScheduledPublishAt] = useState('');
  const [appliedGigIds, setAppliedGigIds] = useState<string[]>([]);
  const [incomingGigApplications, setIncomingGigApplications] = useState<HireRequest[]>([]);
  const [pendingSeekerHireRequests, setPendingSeekerHireRequests] = useState<HireRequest[]>([]);
  const [applyingGigId, setApplyingGigId] = useState<string | null>(null);

  // Success Congratulatory Pop-up State
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Your action was successful!');

  // Hire Request & Live Navigation State
  const [activeHireRequest, setActiveHireRequest] = useState<HireRequest | null>(null);
  const [incomingHireRequest, setIncomingHireRequest] = useState<HireRequest | null>(null);
  const [waitingForAccept, setWaitingForAccept] = useState(false);
  const [hiredService, setHiredService] = useState<ServiceItem | null>(null);

  // Navigation State
  const [navigationActive, setNavigationActive] = useState(false);
  const [remainingDistance, setRemainingDistance] = useState('2.4 km');
  const [remainingEta, setRemainingEta] = useState('5 mins');
  const [hasArrived, setHasArrived] = useState(false);
  const [serviceCurrentLoc, setServiceCurrentLoc] = useState<[number, number] | null>(null);

  // Navigation Map Refs
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const routeLineCasingRef = useRef<L.Polyline | null>(null);
  const serviceMovingMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const movementTimerRef = useRef<any>(null);
  const routeCoordsRef = useRef<[number, number][]>([]);
  const routeIndexRef = useRef<number>(0);
  const navGenerationRef = useRef<number>(0);
  const activeHireRequestRef = useRef<HireRequest | null>(null);
  const navigationActiveRef = useRef<boolean>(false);
  useEffect(() => {
    activeHireRequestRef.current = activeHireRequest;
  }, [activeHireRequest]);
  useEffect(() => {
    navigationActiveRef.current = navigationActive;
    updateAllMapMarkersRef.current();
  }, [navigationActive]);

  // Ring loud realistic bell immediately and repeat while incoming hire request / GiG application popup is visible
  useEffect(() => {
    if (!incomingHireRequest?.id || !gigBellSoundEnabled || !soundEnabled) return;
    playLoudHireRequestBell();
    const repeatTimer = setInterval(() => {
      playLoudHireRequestBell();
    }, 3200);
    return () => clearInterval(repeatTimer);
  }, [incomingHireRequest?.id, gigBellSoundEnabled, soundEnabled]);

  // Cancellation Modal State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState(CLIENT_CANCEL_SUGGESTIONS[0]);
  const [customCancelReason, setCustomCancelReason] = useState('');
  const [cancellationAlert, setCancellationAlert] = useState<{ cancelledBy: string; reason: string } | null>(null);

  // Star Rating & GiG Completed Modal State (User only!)
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [ratingFeedback, setRatingFeedback] = useState('');

  // Thank User Pop-up Animation Modal State
  const [thankUserModalOpen, setThankUserModalOpen] = useState(false);
  const [thankUserData, setThankUserData] = useState<{ serviceName: string; rating: number } | null>(null);

  // Service Congratulations Pop-up Animation Modal State
  const [serviceCongratModalOpen, setServiceCongratModalOpen] = useState(false);
  const [serviceCongratData, setServiceCongratData] = useState<{ requestId?: string; rating: number; clientName: string; newRating: string; comment?: string } | null>(null);

  // Welcome Back Pop-Up Animation State
  const [welcomeBackModalOpen, setWelcomeBackModalOpen] = useState(false);
  const [welcomeBackUser, setWelcomeBackUser] = useState<{ name: string; selfieUrl?: string | null } | null>(null);
  const welcomeBackShownForSessionRef = useRef(false);

  // Logout Passive Income & Referral Link Pop-Up State
  const [logoutSharePopupOpen, setLogoutSharePopupOpen] = useState(false);
  const [logoutShareStep, setLogoutShareStep] = useState<'ask' | 'steps'>('ask');
  const [logoutShareUrl, setLogoutShareUrl] = useState('');
  const [logoutShareCopied, setLogoutShareCopied] = useState(false);

  // Main Admin (Lucihanomatthews@gmail.com), SLA Warning & Terms State
  const [mainAdminUid, setMainAdminUid] = useState<string>(() => {
    try {
      return localStorage.getItem('osm_main_admin_uid') || '';
    } catch {
      return '';
    }
  });
  const [frozenUsersList, setFrozenUsersList] = useState<Array<UserProfile & { uid: string }>>([]);
  const [isUnfreezingUserUid, setIsUnfreezingUserUid] = useState<string | null>(null);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [registerAgreedTerms, setRegisterAgreedTerms] = useState(false);
  const [referralSlaWarningModalOpen, setReferralSlaWarningModalOpen] = useState(false);
  const [referralSlaForfeitModalData, setReferralSlaForfeitModalData] = useState<{
    lostReferrals: string[];
    warningCount: number;
    isNowFrozen: boolean;
  } | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const processingSlaReferralIdsRef = useRef<Set<string>>(new Set());
  const shownSlaWarningSessionRef = useRef<string>('');
  const isMainAdmin = isMainAdminEmail(auth.currentUser?.email || userProfile.email);
  const isReferralRejectedGate = Boolean(
    currentUid &&
      String(myReferralRecord?.status || '').trim().toLowerCase() === 'rejected'
  );
  const myReferralItemStatuses = resolveReferralItemStatuses(myReferralRecord);
  const myReferralStatusNormalized = String(myReferralRecord?.status || '').trim().toLowerCase();
  const isUserProfileVerifiedBadge = Boolean(
    currentUid &&
      userProfile.isVerified &&
      !userProfile.accountDisabled &&
      (!userProfile.isFrozen || isMainAdmin) &&
      !isReferralRejectedGate &&
      (isMainAdmin || !myReferralRecord || myReferralStatusNormalized === 'approved')
  );
  const userVerifiedRef = useRef<boolean>(false);
  useEffect(() => {
    userVerifiedRef.current = isUserProfileVerifiedBadge;
  }, [isUserProfileVerifiedBadge]);
  const [verifiedUserIdsFromDirectory, setVerifiedUserIdsFromDirectory] = useState<string[]>([]);
  useEffect(() => {
    if (!authResolved || !currentUid) {
      setVerifiedUserIdsFromDirectory([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'users'), limit(200)));
        if (cancelled) return;
        const verifiedIds: string[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Partial<UserProfile>;
          const isEmailAdmin = isMainAdminEmail(d.email);
          if (d.isVerified && !d.accountDisabled && (!d.isFrozen || isEmailAdmin)) {
            verifiedIds.push(docSnap.id);
          }
        });
        setVerifiedUserIdsFromDirectory(verifiedIds);
      } catch {
        // Non-blocking fallback if directory read is restricted
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authResolved, currentUid]);

  const verifiedUserIdSet = useMemo(() => {
    const next = new Set<string>(verifiedUserIdsFromDirectory);
    if (isUserProfileVerifiedBadge && currentUid) {
      next.add(currentUid);
    }
    joinedReferrals.forEach((r) => {
      const st = String(r.status || '').trim().toLowerCase();
      if (r.referredUserId) {
        if (st === 'approved') {
          next.add(r.referredUserId);
        } else if (st === 'rejected' || st === 'frozen' || st === 'pending') {
          next.delete(r.referredUserId);
        }
      }
    });
    return next;
  }, [verifiedUserIdsFromDirectory, isUserProfileVerifiedBadge, currentUid, joinedReferrals]);

  const verifiedUserIdSetRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    verifiedUserIdSetRef.current = verifiedUserIdSet;
  }, [verifiedUserIdSet]);

  const isOwnerVerifiedBadge = (ownerUid?: string, explicitFlag?: boolean): boolean => {
    if (ownerUid && currentUid && ownerUid === currentUid) {
      return isUserProfileVerifiedBadge;
    }
    if (ownerUid && verifiedUserIdSet.has(ownerUid)) return true;
    return Boolean(explicitFlag);
  };

  // Keep existing user's services & market listings synced with current verified badge state
  useEffect(() => {
    if (!authResolved || !currentUid) return;
    const outOfSyncServices = services.filter(
      (s) => s.userId === currentUid && s.providerVerified !== isUserProfileVerifiedBadge
    );
    const outOfSyncMarket = marketListings.filter(
      (m) => m.userId === currentUid && m.providerVerified !== isUserProfileVerifiedBadge
    );
    if (outOfSyncServices.length === 0 && outOfSyncMarket.length === 0) return;

    if (outOfSyncServices.length > 0) {
      const svcIds = outOfSyncServices.map((s) => s.id);
      setServices((prev) =>
        prev.map((s) => (svcIds.includes(s.id) ? { ...s, providerVerified: isUserProfileVerifiedBadge } : s))
      );
      void Promise.allSettled(
        svcIds.map((id) => updateDoc(doc(db, 'services', id), { providerVerified: isUserProfileVerifiedBadge }))
      );
    }
    if (outOfSyncMarket.length > 0) {
      const mktIds = outOfSyncMarket.map((m) => m.id);
      setMarketListings((prev) =>
        prev.map((m) => (mktIds.includes(m.id) ? { ...m, providerVerified: isUserProfileVerifiedBadge } : m))
      );
      void Promise.allSettled(
        mktIds.map((id) => updateDoc(doc(db, 'marketListings', id), { providerVerified: isUserProfileVerifiedBadge }))
      );
    }
  }, [authResolved, currentUid, isUserProfileVerifiedBadge, services, marketListings]);

  const hideBottomNav = activeTab === 'profile' && authStep === 'signin';

  const renderGreenVerifiedBadge = (size = 16, offset = -2) => (
    <span
      title="Verified"
      aria-label="Verified"
      style={{
        position: 'absolute',
        bottom: `${offset}px`,
        right: `${offset}px`,
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        backgroundColor: '#16a34a',
        border: size <= 13 ? '1.5px solid #ffffff' : '2px solid #ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 6px rgba(22, 163, 74, 0.45)',
        zIndex: 5,
        boxSizing: 'border-box',
        pointerEvents: 'none',
      }}
    >
      <Check style={{ width: `${Math.max(7, Math.round(size * 0.62))}px`, height: `${Math.max(7, Math.round(size * 0.62))}px`, color: '#ffffff', strokeWidth: 3.5 }} />
    </span>
  );

  const buildGreenVerifiedBadgeHtml = (size = 14, offset = -2) => {
    const iconSize = Math.max(7, Math.round(size * 0.62));
    const borderW = size <= 12 ? 1.5 : 2;
    return `<span title="Verified" style="position: absolute; bottom: ${offset}px; right: ${offset}px; width: ${size}px; height: ${size}px; border-radius: 50%; background: #16a34a; border: ${borderW}px solid #ffffff; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(22, 163, 74, 0.45); z-index: 6; box-sizing: border-box; pointer-events: none;"><svg viewBox="0 0 24 24" width="${iconSize}" height="${iconSize}" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>`;
  };

  // Immediately close Welcome Back pop-up if rejection status arrives after sign-in
  useEffect(() => {
    if (isReferralRejectedGate && welcomeBackModalOpen) {
      setWelcomeBackModalOpen(false);
    }
  }, [isReferralRejectedGate, welcomeBackModalOpen]);

  useEffect(() => {
    const id = setInterval(() => {
      setNowTickMs(Date.now());
    }, 30000);
    return () => clearInterval(id);
  }, []);

  // Keep ref in sync so the launch splash timer knows whether the user is already verified
  useEffect(() => {
    isVerifiedSessionRef.current = Boolean(currentUid && userProfile.isVerified);
  }, [currentUid, userProfile.isVerified]);

  // Trigger Welcome Back Pop-Up for returning signed-in verified users after splash
  useEffect(() => {
    if (showLaunchSplash || showTrustBoard) return;
    if (!authResolved || !currentUid || !userProfile.isVerified) return;
    if (isReferralRejectedGate) return;
    if (welcomeBackShownForSessionRef.current) return;

    welcomeBackShownForSessionRef.current = true;
    const displayName = userProfile.name?.trim() || auth.currentUser?.displayName?.split(' ')[0] || 'Friend';
    setWelcomeBackUser({
      name: displayName,
      selfieUrl: userProfile.selfieUrl || null
    });
    setWelcomeBackModalOpen(true);
  }, [showLaunchSplash, showTrustBoard, authResolved, currentUid, userProfile.isVerified, userProfile.name, userProfile.selfieUrl, isReferralRejectedGate]);

  // Keep Welcome Back greeting details updated if profile finishes loading right after opening
  useEffect(() => {
    if (!welcomeBackModalOpen || !userProfile.isVerified) return;
    const displayName = userProfile.name?.trim() || auth.currentUser?.displayName?.split(' ')[0] || 'Friend';
    const nextSelfie = userProfile.selfieUrl || null;
    setWelcomeBackUser(prev => {
      if (prev && prev.name === displayName && prev.selfieUrl === nextSelfie) return prev;
      return { name: displayName, selfieUrl: nextSelfie };
    });
  }, [welcomeBackModalOpen, userProfile.isVerified, userProfile.name, userProfile.selfieUrl]);

  // Auto-dismiss Welcome Back Pop-Up smoothly after 5 seconds if not manually closed
  useEffect(() => {
    if (!welcomeBackModalOpen) return;
    const timer = setTimeout(() => {
      setWelcomeBackModalOpen(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, [welcomeBackModalOpen]);

  const defaultCenter: [number, number] = [51.505, -0.09];
  const defaultZoom = 13;

  const clearNavigationFromMap = () => {
    navGenerationRef.current += 1;
    if (movementTimerRef.current) {
      clearInterval(movementTimerRef.current);
      movementTimerRef.current = null;
    }
    if (routePolylineRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(routePolylineRef.current); } catch {}
      routePolylineRef.current = null;
    }
    if (routeLineCasingRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(routeLineCasingRef.current); } catch {}
      routeLineCasingRef.current = null;
    }
    if (serviceMovingMarkerRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(serviceMovingMarkerRef.current); } catch {}
      serviceMovingMarkerRef.current = null;
    }
    if (destMarkerRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(destMarkerRef.current); } catch {}
      destMarkerRef.current = null;
    }
    routeCoordsRef.current = [];
    routeIndexRef.current = 0;
    setHasArrived(false);
    setServiceCurrentLoc(null);
  };

  const getRoadDirections = async (start: [number, number], end: [number, number]) => {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.routes && data.routes[0] && data.routes[0].geometry) {
        const coords: [number, number][] = data.routes[0].geometry.coordinates.map((pt: [number, number]) => [pt[1], pt[0]]);
        const dist = (data.routes[0].distance / 1000).toFixed(1) + ' km';
        const duration = Math.max(1, Math.round(data.routes[0].duration / 60)) + ' mins';
        return { coords, dist, duration };
      }
    } catch (err) {
      console.warn('OSRM routing fallback:', err);
    }
    // High-contrast natural road-curve fallback
    const fallbackCoords: [number, number][] = [];
    const segments = 24;
    for (let i = 0; i <= segments; i++) {
      const factor = i / segments;
      const curve = Math.sin(factor * Math.PI) * 0.0035;
      fallbackCoords.push([
        start[0] + (end[0] - start[0]) * factor + curve,
        start[1] + (end[1] - start[1]) * factor + curve
      ]);
    }
    return { coords: fallbackCoords, dist: '2.5 km', duration: '6 mins' };
  };

  const startNavigationRoute = async (request: HireRequest) => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    clearNavigationFromMap();
    const navGen = navGenerationRef.current;

    let startPt: [number, number] = [Number(request.serviceLat) || defaultCenter[0], Number(request.serviceLng) || defaultCenter[1]];
    const endPt: [number, number] = [Number(request.clientLat) || defaultCenter[0], Number(request.clientLng) || defaultCenter[1]];

    // Ensure visible road route & live service movement even if service and user coordinates are very close
    if (Math.abs(startPt[0] - endPt[0]) < 0.001 && Math.abs(startPt[1] - endPt[1]) < 0.001) {
      startPt = [endPt[0] + 0.011, endPt[1] - 0.014];
    }

    const { coords, dist, duration } = await getRoadDirections(startPt, endPt);
    if (navGen !== navGenerationRef.current || !mapInstanceRef.current) return;
    routeCoordsRef.current = coords;
    routeIndexRef.current = 0;
    setRemainingDistance(dist);
    setRemainingEta(duration);
    setHasArrived(false);
    setServiceCurrentLoc(coords[0]);

    // Concise lady voice announcement on navigation start
    speakLadyVoice('Start navigation');

    // Outer road glow casing
    const casing = L.polyline(coords, {
      color: '#1e3a8a',
      weight: 8,
      opacity: 0.7,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);
    routeLineCasingRef.current = casing;

    // Main road polyline
    const polyline = L.polyline(coords, {
      color: '#2563eb',
      weight: 5,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);
    routePolylineRef.current = polyline;

    // Destination Pin (User Destination)
    const destIcon = L.divIcon({
      className: 'dest-pin',
      html: `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%);">
          <div style="background-color: #ef4444; color: white; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700; box-shadow: 0 4px 10px rgba(239, 68, 68, 0.4); white-space: nowrap; margin-bottom: 2px;">
            🎯 ${request.destination || 'User Destination'}
          </div>
          <div style="width: 14px; height: 14px; background-color: #ef4444; transform: rotate(45deg); border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
        </div>
      `,
      iconSize: [0, 0]
    });
    const destMarker = L.marker(endPt, { icon: destIcon }).addTo(map);
    destMarker.bindPopup(`<b>Destination</b><br/>${request.destination}<br/>Client: ${request.clientName}`);
    destMarkerRef.current = destMarker;

    // Animated small top-down car marker (rotates smoothly to follow road direction)
    const calcHeadingDeg = (a: [number, number], b: [number, number]) => {
      const dx = b[1] - a[1];
      const dy = -(b[0] - a[0]);
      if (Math.abs(dx) < 1e-7 && Math.abs(dy) < 1e-7) return 0;
      return (Math.atan2(dy, dx) * 180) / Math.PI;
    };
    const initialHeading = coords.length > 1 ? calcHeadingDeg(coords[0], coords[1]) : 0;

    const serviceIcon = L.divIcon({
      className: 'service-nav-pin',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 54px; height: 54px; transform: translate(-50%, -50%); pointer-events: auto;">
          <div style="position: absolute; width: 42px; height: 42px; background-color: rgba(37, 99, 235, 0.3); border-radius: 50%; animation: ping 1.4s infinite;"></div>
          <div class="nav-car-rotator" style="transform: rotate(${initialHeading.toFixed(1)}deg); display: flex; align-items: center; justify-content: center; width: 46px; height: 30px; position: relative;">
            <div class="nav-car-beams" style="position: absolute; right: -10px; top: 50%; width: 16px; height: 18px; margin-top: -9px; background: linear-gradient(90deg, rgba(254, 240, 138, 0.85), rgba(254, 240, 138, 0)); clip-path: polygon(0% 28%, 100% 0%, 100% 100%, 0% 72%); pointer-events: none;"></div>
            <svg class="nav-car-body-driving" width="34" height="19" viewBox="0 0 38 22" style="filter: drop-shadow(0 3px 5px rgba(15, 23, 42, 0.45)); display: block;" aria-hidden="true">
              <!-- Tires -->
              <rect x="6" y="1" width="7" height="3" rx="1.2" fill="#0f172a" />
              <rect x="24" y="1" width="7" height="3" rx="1.2" fill="#0f172a" />
              <rect x="6" y="18" width="7" height="3" rx="1.2" fill="#0f172a" />
              <rect x="24" y="18" width="7" height="3" rx="1.2" fill="#0f172a" />
              <!-- Side mirrors -->
              <ellipse cx="23.5" cy="2.2" rx="1.2" ry="1.8" fill="#1d4ed8" />
              <ellipse cx="23.5" cy="19.8" rx="1.2" ry="1.8" fill="#1d4ed8" />
              <!-- Car body -->
              <rect x="2" y="3" width="34" height="16" rx="6" fill="#2563eb" stroke="#ffffff" stroke-width="1.4" />
              <!-- Roof / Cabin -->
              <rect x="9" y="5.5" width="17" height="11" rx="3.8" fill="#60a5fa" />
              <!-- Windshield & rear glass -->
              <path d="M22.5 6.2c2.2.8 3.2 2.4 3.2 4.8s-1 4-3.2 4.8l-1.5-1.1c1-.6 1.5-1.9 1.5-3.7s-.5-3.1-1.5-3.7l1.5-1.1z" fill="#0f172a" />
              <path d="M11.2 6.8l-1.6 1c-.6.9-.8 2-.8 3.2s.2 2.3.8 3.2l1.6 1c-.4-.9-.6-2.4-.6-4.2s.2-3.3.6-4.2z" fill="#1e293b" />
              <!-- Headlights (front = right) -->
              <rect x="34.2" y="5.5" width="2" height="3.2" rx="0.8" fill="#fef08a" />
              <rect x="34.2" y="13.3" width="2" height="3.2" rx="0.8" fill="#fef08a" />
              <!-- Taillights (back = left) -->
              <rect x="1.8" y="5.8" width="1.8" height="3" rx="0.7" fill="#ef4444" />
              <rect x="1.8" y="13.2" width="1.8" height="3" rx="0.7" fill="#ef4444" />
            </svg>
          </div>
        </div>
      `,
      iconSize: [0, 0]
    });
    const sMarker = L.marker(coords[0], { icon: serviceIcon }).addTo(map);
    sMarker.bindPopup(`<b>${request.serviceName}</b><br/>${request.serviceTrade || 'Service'} En Route`);
    serviceMovingMarkerRef.current = sMarker;

    // Fit map bounds safely to show entire road route
    try {
      const size = map.getSize();
      if (size && size.x > 50 && size.y > 50) {
        map.fitBounds(polyline.getBounds(), { padding: [90, 90] });
      }
    } catch {}

    // Step-by-step movement along road waypoints so user monitors service movement
    const totalDistNum = parseFloat(dist) || 3.0;
    const totalMinsNum = parseInt(duration) || 6;

    movementTimerRef.current = setInterval(() => {
      routeIndexRef.current += 1;
      const curIdx = routeIndexRef.current;
      if (curIdx < coords.length) {
        const prevPt = coords[Math.max(0, curIdx - 1)];
        const pt = coords[curIdx];
        const headingDeg = calcHeadingDeg(prevPt, pt);
        setServiceCurrentLoc(pt);
        if (serviceMovingMarkerRef.current) {
          serviceMovingMarkerRef.current.setLatLng(pt);
          const el = serviceMovingMarkerRef.current.getElement();
          const rotator = el ? el.querySelector('.nav-car-rotator') as HTMLElement | null : null;
          if (rotator) {
            rotator.style.transform = `rotate(${headingDeg.toFixed(1)}deg)`;
          }
        }
        const remainingRatio = Math.max(0, 1 - (curIdx / coords.length));
        const remD = (totalDistNum * remainingRatio).toFixed(1);
        setRemainingDistance(remD > '0.1' ? `${remD} km` : `${Math.round(remainingRatio * 800)} m`);
        setRemainingEta(`${Math.max(1, Math.round(totalMinsNum * remainingRatio))} mins`);
      } else {
        setHasArrived(true);
        setCancelModalOpen(false);
        setRemainingDistance('0 m (Arrived)');
        setRemainingEta('Arrived!');
        const el = serviceMovingMarkerRef.current?.getElement();
        if (el) {
          const carBody = el.querySelector('.nav-car-body-driving') as HTMLElement | null;
          if (carBody) carBody.style.animation = 'none';
          const beams = el.querySelector('.nav-car-beams') as HTMLElement | null;
          if (beams) beams.style.display = 'none';
        }
        speakLadyVoice('Arrived at destination');
        if (movementTimerRef.current) {
          clearInterval(movementTimerRef.current);
          movementTimerRef.current = null;
        }
      }
    }, 1800);
  };

  const initials = userProfile.name && userProfile.surname 
    ? `${userProfile.name[0]}${userProfile.surname[0]}`.toUpperCase() 
    : 'OM';

  const userProfileRef = useRef<UserProfile>(userProfile);
  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  const activeTabRef = useRef<'seekers' | 'referrals' | 'gigs' | 'market' | 'profile'>(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Verify Supabase project connectivity on startup
  useEffect(() => {
    checkSupabaseConnection()
      .then((res) => {
        if (!res.connected && res.missingEnvVars.length > 0) {
          console.info('Supabase configuration pending:', res.missingEnvVars.join(', '));
        } else if (!res.connected && res.error) {
          console.warn('Supabase connection check:', res.error);
        }
      })
      .catch(() => {});
  }, []);

  // Sync services from Supabase Realtime collection + post notifications
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'services'), (snapshot) => {
      const list: ServiceItem[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const rawLat = Number(data.lat);
        const rawLng = Number(data.lng);
        list.push({
          id: docSnap.id,
          ...data,
          lat: isFinite(rawLat) ? rawLat : defaultCenter[0],
          lng: isFinite(rawLng) ? rawLng : defaultCenter[1]
        } as ServiceItem);
      });
      setServices(list);

      const onlineServices = list.filter(s => s.isOnline !== false);
      if (!servicesSnapInitRef.current) {
        servicesSnapInitRef.current = true;
        list.forEach(s => knownServiceIdsRef.current.add(s.id));
        const lastSeenAt = localStorage.getItem('osm_notif_last_seen_at') || '';
        const seededNotifs: PostNotification[] = onlineServices
          .slice()
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, 8)
          .map(s => ({
            id: `svc_${s.id}`,
            kind: 'service',
            refId: s.id,
            title: `${s.name} • ${s.trade}`,
            subtitle: s.description || 'Service is online and ready to hire',
            location: s.location,
            image: s.providerLogo,
            createdAt: s.createdAt || ''
          }));

        if (!lastSeenAt && seededNotifs.length > 0) {
          setReadNotifIds(prev => {
            const merged = Array.from(new Set([...prev, ...seededNotifs.map(n => n.id)])).slice(0, 150);
            try {
              localStorage.setItem('osm_read_notif_ids', JSON.stringify(merged));
              localStorage.setItem('osm_notif_last_seen_at', new Date().toISOString());
            } catch {}
            return merged;
          });
        } else if (lastSeenAt && seededNotifs.some(n => n.createdAt && n.createdAt > lastSeenAt) && notificationsEnabledRef.current && notifyServicesEnabledRef.current) {
          setBellRinging(true);
          setTimeout(() => setBellRinging(false), 1500);
        }

        if (seededNotifs.length > 0) {
          setPostNotifications(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            const merged = [...seededNotifs.filter(n => !existingIds.has(n.id)), ...prev];
            merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            return merged.slice(0, 30);
          });
        }
      } else {
        const newlyAdded = onlineServices.filter(s => !knownServiceIdsRef.current.has(s.id));
        list.forEach(s => knownServiceIdsRef.current.add(s.id));
        if (newlyAdded.length > 0) {
          const freshNotifs: PostNotification[] = newlyAdded.map(s => ({
            id: `svc_${s.id}`,
            kind: 'service',
            refId: s.id,
            title: `${s.name} • ${s.trade}`,
            subtitle: s.description || 'New service posted nearby',
            location: s.location,
            image: s.providerLogo,
            createdAt: s.createdAt || new Date().toISOString()
          }));
          setPostNotifications(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            return [...freshNotifs.filter(n => !existingIds.has(n.id)), ...prev].slice(0, 30);
          });
          if (notificationsEnabledRef.current && notifyServicesEnabledRef.current) {
            setBellRinging(true);
            setTimeout(() => setBellRinging(false), 1500);
            playNotificationBellSound();
          }
        }
      }
    }, (err) => {
      handleRealtimeError(err, 'Services sync error');
    });
    return () => unsub();
  }, []);

  // Automatically publish the current user's scheduled GiG posts once their publish time arrives
  useEffect(() => {
    const activeUid = currentUid || auth.currentUser?.uid;
    if (!activeUid) return;
    const dueGigs = services.filter(
      s =>
        s.userId === activeUid &&
        isGigPostItem(s) &&
        s.isOnline === false &&
        s.manuallyOffline !== true &&
        Boolean(s.scheduledPublishAt) &&
        isGigScheduleDue(s, nowTickMs)
    );
    if (dueGigs.length === 0) return;
    dueGigs.forEach((gig) => {
      updateDoc(doc(db, 'services', gig.id), { isOnline: true }).catch(() => {});
    });
  }, [services, currentUid, nowTickMs]);

  // Sync market listings from Supabase Realtime collection + post notifications
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'marketListings'), (snapshot) => {
      const list: MarketListing[] = [];
      snapshot.forEach(docSnap => {
        list.push({
          id: docSnap.id,
          ...(docSnap.data() as Omit<MarketListing, 'id'>)
        });
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setMarketListings(list);

      const marketOnly = list.filter(m => m.type === 'market');
      if (!marketSnapInitRef.current) {
        marketSnapInitRef.current = true;
        list.forEach(m => knownMarketIdsRef.current.add(m.id));
        const lastSeenAt = localStorage.getItem('osm_notif_last_seen_at') || '';
        const seededNotifs: PostNotification[] = marketOnly.slice(0, 8).map(m => ({
          id: `mkt_${m.id}`,
          kind: 'market',
          refId: m.id,
          title: m.title,
          subtitle: `${m.category}${m.priceOrReward ? ` • ${m.priceOrReward}` : ''}`,
          location: m.location,
          image: m.images && m.images[0] ? m.images[0] : m.providerLogo,
          createdAt: m.createdAt || ''
        }));

        if (!lastSeenAt && seededNotifs.length > 0) {
          setReadNotifIds(prev => {
            const merged = Array.from(new Set([...prev, ...seededNotifs.map(n => n.id)])).slice(0, 150);
            try {
              localStorage.setItem('osm_read_notif_ids', JSON.stringify(merged));
              localStorage.setItem('osm_notif_last_seen_at', new Date().toISOString());
            } catch {}
            return merged;
          });
        } else if (lastSeenAt && seededNotifs.some(n => n.createdAt && n.createdAt > lastSeenAt) && notificationsEnabledRef.current && notifyItemsEnabledRef.current) {
          setBellRinging(true);
          setTimeout(() => setBellRinging(false), 1500);
        }

        if (seededNotifs.length > 0) {
          setPostNotifications(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            const merged = [...seededNotifs.filter(n => !existingIds.has(n.id)), ...prev];
            merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            return merged.slice(0, 30);
          });
        }
      } else {
        const newlyAdded = marketOnly.filter(m => !knownMarketIdsRef.current.has(m.id));
        list.forEach(m => knownMarketIdsRef.current.add(m.id));
        if (newlyAdded.length > 0) {
          const freshNotifs: PostNotification[] = newlyAdded.map(m => ({
            id: `mkt_${m.id}`,
            kind: 'market',
            refId: m.id,
            title: m.title,
            subtitle: `${m.category}${m.priceOrReward ? ` • ${m.priceOrReward}` : ''}`,
            location: m.location,
            image: m.images && m.images[0] ? m.images[0] : m.providerLogo,
            createdAt: m.createdAt || new Date().toISOString()
          }));
          setPostNotifications(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            return [...freshNotifs.filter(n => !existingIds.has(n.id)), ...prev].slice(0, 30);
          });
          if (notificationsEnabledRef.current && notifyItemsEnabledRef.current) {
            setBellRinging(true);
            setTimeout(() => setBellRinging(false), 1500);
            playNotificationBellSound();
          }
        }
      }
    }, (err) => {
      handleRealtimeError(err, 'Market listings sync error');
    });
    return () => unsub();
  }, []);

  // Sync referrals who joined ONLY through the current user's invite link
  useEffect(() => {
    if (!currentUid) {
      setJoinedReferrals([]);
      setMyReferralRecord(null);
      setReferralApprovedCongratModalOpen(false);
      setReferralApprovedCongratData(null);
      shownApprovalSignatureRef.current = null;
      setIncomingMarketRequests([]);
      setSentMarketRequests([]);
      setActiveOwnerMarketPopup(null);
      setActiveBuyerMarketAlert(null);
      dismissedOwnerMarketPopupIdsRef.current.clear();
      ackedBuyerMarketAlertIdsRef.current.clear();
      alertedOwnerMarketReqIdsRef.current.clear();
      return;
    }

    const isAdminUser = isMainAdminEmail(auth.currentUser?.email || userProfile.email);
    const referralsQueryRef = isAdminUser
      ? query(collection(db, 'referrals'), limit(100))
      : query(
          collection(db, 'referrals'),
          where('referrerId', '==', currentUid),
          limit(50)
        );
    const unsubReferrals = onSnapshot(referralsQueryRef, (snapshot) => {
      const list: ReferralJoin[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as Omit<ReferralJoin, 'id'>;
        list.push({
          id: docSnap.id,
          ...data
        });
        if (isAdminUser && data.referrerId === MAIN_ADMIN_FALLBACK_REFERRER_ID && currentUid) {
          updateDoc(doc(db, 'referrals', docSnap.id), {
            referrerId: currentUid,
            routedToMainAdmin: true,
            routedToMainAdminAt: data.routedToMainAdminAt || new Date().toISOString()
          }).catch(() => {});
        }
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setJoinedReferrals(list);
    }, (err) => {
      handleRealtimeError(err, 'Referrals sync error');
    });

    const applyMyReferralRecord = (record: ReferralJoin | null) => {
      if (!record) {
        setMyReferralRecord(null);
        return;
      }
      const normalizedStatus = String(record.status || 'pending').trim().toLowerCase() as ReferralJoin['status'];
      const normalizedRecord: ReferralJoin = { ...record, status: normalizedStatus };
      setMyReferralRecord(normalizedRecord);

      if (normalizedStatus === 'approved') {
        const eventSig = normalizedRecord.reviewedAt || normalizedRecord.createdAt || 'approved';
        let ackedSig: string | null = null;
        try {
          ackedSig = localStorage.getItem(`osm_referral_approved_ack_${currentUid}`);
        } catch {}
        if (ackedSig !== eventSig && shownApprovalSignatureRef.current !== eventSig) {
          shownApprovalSignatureRef.current = eventSig;
          setReferralApprovedCongratData(normalizedRecord);
          setReferralApprovedCongratModalOpen(true);
          playCelebrationChime();
        }
      } else {
        setReferralApprovedCongratModalOpen(false);
      }
    };

    const myReferralDocRef = doc(db, 'referrals', currentUid);
    const unsubMyReferral = onSnapshot(myReferralDocRef, async (docSnap) => {
      if (docSnap.exists()) {
        const record: ReferralJoin = {
          id: docSnap.id,
          ...(docSnap.data() as Omit<ReferralJoin, 'id'>)
        };
        applyMyReferralRecord(record);
        return;
      }

      // Fallback 1: look up referral row by referredUserId in case document id differs from auth uid
      try {
        const byUidSnap = await getDocs(
          query(collection(db, 'referrals'), where('referredUserId', '==', currentUid), limit(5))
        );
        if (!byUidSnap.empty) {
          const sorted = byUidSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralJoin, 'id'>) }))
            .sort((a, b) => (b.reviewedAt || b.createdAt || '').localeCompare(a.reviewedAt || a.createdAt || ''));
          applyMyReferralRecord(sorted[0]);
          return;
        }
      } catch {}

      // Fallback 2: look up referral row by email (case-insensitive)
      const myEmail = (auth.currentUser?.email || userProfile.email || '').trim().toLowerCase();
      if (myEmail) {
        try {
          const byEmailSnap = await getDocs(query(collection(db, 'referrals'), limit(100)));
          const emailMatches = byEmailSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralJoin, 'id'>) }))
            .filter((r) => (r.referredEmail || '').trim().toLowerCase() === myEmail)
            .sort((a, b) => (b.reviewedAt || b.createdAt || '').localeCompare(a.reviewedAt || a.createdAt || ''));
          if (emailMatches.length > 0) {
            applyMyReferralRecord(emailMatches[0]);
            return;
          }
        } catch {}
      }

      applyMyReferralRecord(null);
    }, (err) => {
      handleRealtimeError(err, 'My referral status sync error');
    });

    // Real-time Market Viewing & Buy Requests for Owner
    const ownerMarketReqQuery = query(
      collection(db, 'marketRequests'),
      where('ownerId', '==', currentUid),
      limit(30)
    );
    const unsubOwnerMarketReqs = onSnapshot(ownerMarketReqQuery, (snapshot) => {
      const list: MarketRequest[] = [];
      snapshot.forEach((docSnap) => {
        list.push({
          id: docSnap.id,
          ...(docSnap.data() as Omit<MarketRequest, 'id'>)
        });
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setIncomingMarketRequests(list);

      const nextPending = list.find(
        (r) => r.status === 'pending' && !dismissedOwnerMarketPopupIdsRef.current.has(r.id)
      );
      if (nextPending) {
        setActiveOwnerMarketPopup((prev) => {
          if (prev && prev.id === nextPending.id) return nextPending;
          return prev || nextPending;
        });
        if (!alertedOwnerMarketReqIdsRef.current.has(nextPending.id)) {
          alertedOwnerMarketReqIdsRef.current.add(nextPending.id);
          playCelebrationChime();
        }
      } else {
        setActiveOwnerMarketPopup((prev) => {
          if (!prev) return null;
          const stillPending = list.find((r) => r.id === prev.id && r.status === 'pending');
          return stillPending || null;
        });
      }
    }, (err) => {
      handleRealtimeError(err, 'Incoming market requests sync error');
    });

    // Real-time Market Viewing & Buy Requests sent by Current User (Buyer)
    const buyerMarketReqQuery = query(
      collection(db, 'marketRequests'),
      where('buyerId', '==', currentUid),
      limit(30)
    );
    const unsubBuyerMarketReqs = onSnapshot(buyerMarketReqQuery, (snapshot) => {
      const list: MarketRequest[] = [];
      snapshot.forEach((docSnap) => {
        list.push({
          id: docSnap.id,
          ...(docSnap.data() as Omit<MarketRequest, 'id'>)
        });
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setSentMarketRequests(list);

      const unackedDecision = list.find(
        (r) =>
          (r.status === 'accepted' || r.status === 'rejected') &&
          !r.buyerNotified &&
          !ackedBuyerMarketAlertIdsRef.current.has(r.id)
      );
      if (unackedDecision) {
        if (unackedDecision.requestType === 'buy' && unackedDecision.status === 'accepted') {
          // Buy acceptance launches live map navigation immediately for buyer; mark notified so the alert does not block the map
          ackedBuyerMarketAlertIdsRef.current.add(unackedDecision.id);
          setActiveBuyerMarketAlert(null);
          updateDoc(doc(db, 'marketRequests', unackedDecision.id), {
            buyerNotified: true,
            updatedAt: new Date().toISOString()
          }).catch(() => {});
        } else {
          setActiveBuyerMarketAlert(unackedDecision);
          if (unackedDecision.status === 'accepted') {
            playCelebrationChime();
          }
        }
      }
    }, (err) => {
      handleRealtimeError(err, 'Sent market requests sync error');
    });

    return () => {
      unsubReferrals();
      unsubMyReferral();
      unsubOwnerMarketReqs();
      unsubBuyerMarketReqs();
    };
  }, [currentUid]);

  // Supabase Auth State Listener & Profile Synchronization
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (authUser) => {
      setCurrentUid(authUser ? authUser.uid : null);
      setAuthResolved(true);
      if (!authUser) {
        hasAutoRoutedRegisteredRef.current = false;
        isVerifiedSessionRef.current = false;
        setAppliedGigIds([]);
        setIncomingGigApplications([]);
        setAuthStep('signin');
        setActiveTab('profile');
        setBankTransferDetails({ ...EMPTY_BANK_DETAILS });
        setBankForm({ ...EMPTY_BANK_DETAILS });
        setReferrerBankDetails(null);
        return;
      }

      const cachedUserBank = loadCachedBankDetails(authUser.uid);
      if (cachedUserBank.accountNumber) {
        setBankTransferDetails(cachedUserBank);
        setBankForm(cachedUserBank);
      }

      const cacheKey = `osm_user_profile_cache_${authUser.uid}`;
      let cachedVerified = false;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          setUserProfile(parsed);
          setProfileForm(parsed);
          if (parsed.bankTransferDetails?.accountNumber) {
            const normalized = {
              bankName: String(parsed.bankTransferDetails.bankName || ''),
              accountHolder: String(parsed.bankTransferDetails.accountHolder || ''),
              accountNumber: String(parsed.bankTransferDetails.accountNumber || ''),
              routingOrBranchCode: String(parsed.bankTransferDetails.routingOrBranchCode || ''),
              paymentReference: String(parsed.bankTransferDetails.paymentReference || ''),
              updatedAt: parsed.bankTransferDetails.updatedAt ? String(parsed.bankTransferDetails.updatedAt) : undefined
            };
            setBankTransferDetails(normalized);
            setBankForm(normalized);
          }
          if (parsed.isVerified) {
            cachedVerified = true;
            isVerifiedSessionRef.current = true;
            setShowTrustBoard(false);
            setAuthStep('verified_profile');
            setRegistrationGateNotice('');
            if (!hasAutoRoutedRegisteredRef.current) {
              hasAutoRoutedRegisteredRef.current = true;
              setActiveTab('gigs');
            }
          }
        }
      } catch {}

      let isAccountCurrentlyDisabled = Boolean(userProfile.accountDisabled);
      try {
        const userDocRef = doc(db, 'users', authUser.uid);
        const userDoc = await getDoc(userDocRef);
        const activeRefUid = extractReferrerId(invitedByUid || localStorage.getItem('osm_pending_referrer_uid') || '');
        const validReferrer = activeRefUid && activeRefUid !== authUser.uid ? activeRefUid : undefined;

        if (userDoc.exists()) {
          const data = userDoc.data() as UserProfile;
          const mergedData = (!data.isVerified && !data.referredBy && validReferrer)
            ? { ...data, referredBy: validReferrer }
            : data;
          isAccountCurrentlyDisabled = Boolean(mergedData.accountDisabled);
          setUserProfile(mergedData);
          setProfileForm(mergedData);
          if (mergedData.bankTransferDetails?.accountNumber) {
            const normalized = {
              bankName: String(mergedData.bankTransferDetails.bankName || ''),
              accountHolder: String(mergedData.bankTransferDetails.accountHolder || ''),
              accountNumber: String(mergedData.bankTransferDetails.accountNumber || ''),
              routingOrBranchCode: String(mergedData.bankTransferDetails.routingOrBranchCode || ''),
              paymentReference: String(mergedData.bankTransferDetails.paymentReference || ''),
              updatedAt: mergedData.bankTransferDetails.updatedAt ? String(mergedData.bankTransferDetails.updatedAt) : undefined
            };
            setBankTransferDetails(normalized);
            setBankForm(normalized);
            try {
              localStorage.setItem(`osm_bank_transfer_details_${authUser.uid}`, JSON.stringify(normalized));
              localStorage.setItem('osm_bank_transfer_details', JSON.stringify(normalized));
            } catch {}
          }
          try {
            localStorage.setItem(cacheKey, JSON.stringify(mergedData));
          } catch {}

          if (mergedData.countryCode) {
            const mapped = getCurrencyForCountryCode(mergedData.countryCode, mergedData.countryName);
            setUserCountryCode(mapped.countryCode);
            setDetectedCountryName(mapped.countryName);
          } else if (mergedData.location && localStorage.getItem('osm_currency_manual') !== 'true') {
            const guessedCode = extractCountryCodeFromLocationText(mergedData.location);
            if (guessedCode) {
              const mapped = getCurrencyForCountryCode(guessedCode);
              setUserCountryCode(mapped.countryCode);
              setDetectedCountryName(mapped.countryName);
            }
          }
          if (typeof mergedData.notificationsEnabled === 'boolean') {
            setNotificationsEnabled(mergedData.notificationsEnabled);
          }
          if (typeof mergedData.notifyServicesEnabled === 'boolean') {
            setNotifyServicesEnabled(mergedData.notifyServicesEnabled);
          }
          if (typeof mergedData.notifyItemsEnabled === 'boolean') {
            setNotifyItemsEnabled(mergedData.notifyItemsEnabled);
          }
          if (typeof mergedData.notificationSoundEnabled === 'boolean') {
            setNotificationSoundEnabled(mergedData.notificationSoundEnabled);
          }
          if (typeof mergedData.gigBellSoundEnabled === 'boolean') {
            setGigBellSoundEnabled(mergedData.gigBellSoundEnabled);
          }
          if (typeof mergedData.nearbyMilesRadius === 'number' && mergedData.nearbyMilesRadius > 0) {
            setNearbyMilesRadius(mergedData.nearbyMilesRadius);
            setCustomMilesInput(String(mergedData.nearbyMilesRadius));
          }
          if (mergedData.isVerified) {
            isVerifiedSessionRef.current = true;
            setShowTrustBoard(false);
            setAuthStep('verified_profile');
            if (mergedData.isFrozen && !isMainAdminEmail(authUser.email)) {
              setRegistrationGateNotice(`Your account is frozen after receiving 3 referral response warnings. Please contact ${MAIN_ADMIN_DISPLAY_NAME} for review.`);
              setActiveTab('profile');
            } else if (mergedData.accountDisabled) {
              setRegistrationGateNotice('Your account is currently disabled. You can re-enable it anytime below or in Settings.');
              setActiveTab('profile');
            } else {
              setRegistrationGateNotice('');
              if (!hasAutoRoutedRegisteredRef.current) {
                hasAutoRoutedRegisteredRef.current = true;
                setActiveTab('gigs');
              }
            }
          } else if (!cachedVerified) {
            const hasCapturedSelfie = Boolean(mergedData.selfieUrl && !/googleusercontent\.com/i.test(mergedData.selfieUrl));
            setAuthStep(hasCapturedSelfie ? 'verify_id' : 'verify_selfie');
            setActiveTab('profile');
          }
        } else {
          const initialProfile: UserProfile = {
            email: authUser.email || '',
            name: authUser.displayName?.split(' ')[0] || '',
            surname: authUser.displayName?.split(' ').slice(1).join(' ') || '',
            location: '',
            contact: '',
            selfieUrl: null,
            idDocumentUploaded: false,
            isVerified: false,
            isLocked: false,
            warningCount: 0,
            isFrozen: false,
            ...(validReferrer ? { referredBy: validReferrer } : {})
          };
          setUserProfile(initialProfile);
          setProfileForm(initialProfile);
          setAuthStep('verify_selfie');
          setActiveTab('profile');
          try {
            localStorage.setItem(cacheKey, JSON.stringify(initialProfile));
          } catch {}
          await setDoc(userDocRef, initialProfile).catch(() => {});
        }
      } catch (err) {
        console.warn('Non-blocking onAuthStateChanged database profile sync skipped:', err);
      }

      // Register or resolve main admin UID (Lucihanomatthews@gmail.com)
      try {
        if (isMainAdminEmail(authUser.email)) {
          setMainAdminUid(authUser.uid);
          try {
            localStorage.setItem('osm_main_admin_uid', authUser.uid);
          } catch {}
          await setDoc(doc(db, 'platform', 'mainAccount'), {
            uid: authUser.uid,
            email: MAIN_ADMIN_EMAIL,
            updatedAt: new Date().toISOString()
          }).catch(() => {});
        } else {
          const mainDoc = await getDoc(doc(db, 'platform', 'mainAccount')).catch(() => null);
          if (mainDoc && mainDoc.exists()) {
            const resolvedUid = String(mainDoc.data()?.uid || '');
            if (resolvedUid) {
              setMainAdminUid(resolvedUid);
              try {
                localStorage.setItem('osm_main_admin_uid', resolvedUid);
              } catch {}
            }
          } else {
            const adminUserSnap = await getDocs(
              query(collection(db, 'users'), where('email', 'in', [MAIN_ADMIN_EMAIL, 'Lucihanomatthews@gmail.com']), limit(1))
            ).catch(() => null);
            if (adminUserSnap && !adminUserSnap.empty) {
              const resolvedUid = adminUserSnap.docs[0].id;
              setMainAdminUid(resolvedUid);
              try {
                localStorage.setItem('osm_main_admin_uid', resolvedUid);
              } catch {}
            }
          }
        }
      } catch {}

      // Bring user's services back online on login only if account is active and not frozen
      if (!isAccountCurrentlyDisabled && !userProfile.isFrozen) {
        try {
          const userServicesSnap = await getDocs(
            query(collection(db, 'services'), where('userId', '==', authUser.uid))
          );
          const restorePromises: Promise<void>[] = [];
          userServicesSnap.forEach((svcDoc) => {
            const svcData = svcDoc.data();
            if (!svcData.manuallyOffline && svcData.isOnline === false) {
              restorePromises.push(updateDoc(doc(db, 'services', svcDoc.id), { isOnline: true }));
            }
          });
          if (restorePromises.length > 0) {
            await Promise.all(restorePromises);
          }
        } catch (err) {
          console.warn('Error restoring service online status (quota/offline):', err);
        }
      }
    });
    return () => unsubAuth();
  }, []);

  // Load frozen accounts list when main admin (Lucihanomatthews@gmail.com) views Referrals
  useEffect(() => {
    if (!currentUid || !isMainAdmin || activeTab !== 'referrals') return;
    let cancelled = false;
    getDocs(query(collection(db, 'users'), where('isFrozen', '==', true), limit(25)))
      .then((snap) => {
        if (cancelled) return;
        const rows: Array<UserProfile & { uid: string }> = [];
        snap.forEach((d) => {
          rows.push({ uid: d.id, ...(d.data() as UserProfile) });
        });
        setFrozenUsersList(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUid, isMainAdmin, activeTab]);

  // Enforce 24-hour referral response rule, 5-hour warning grace, forfeiture to Lucihanomatthews@gmail.com, and 3-warning freeze
  useEffect(() => {
    if (!authResolved || !currentUid || isMainAdmin) return;
    const myPending = joinedReferrals.filter(
      (r) => r.referrerId === currentUid && r.status === 'pending' && !r.routedToMainAdmin && Boolean(r.createdAt)
    );
    if (myPending.length === 0) return;

    const warningCandidates: ReferralJoin[] = [];
    const expiredCandidates: ReferralJoin[] = [];

    for (const refItem of myPending) {
      const createdMs = new Date(refItem.createdAt).getTime();
      if (!isFinite(createdMs)) continue;
      const warnStartMs = createdMs + REFERRAL_RESPONSE_WINDOW_MS;
      const deadlineMs = refItem.warningDeadlineAt
        ? new Date(refItem.warningDeadlineAt).getTime()
        : warnStartMs + REFERRAL_WARNING_GRACE_MS;

      if (nowTickMs >= deadlineMs && !refItem.slaPenalizedAt && !processingSlaReferralIdsRef.current.has(refItem.id)) {
        expiredCandidates.push(refItem);
      } else if (nowTickMs >= warnStartMs && nowTickMs < deadlineMs) {
        warningCandidates.push(refItem);
        if (!refItem.warnedAt && !processingSlaReferralIdsRef.current.has(`warn_${refItem.id}`)) {
          processingSlaReferralIdsRef.current.add(`warn_${refItem.id}`);
          updateDoc(doc(db, 'referrals', refItem.id), {
            warnedAt: new Date(warnStartMs).toISOString(),
            warningDeadlineAt: new Date(deadlineMs).toISOString()
          }).catch(() => {
            processingSlaReferralIdsRef.current.delete(`warn_${refItem.id}`);
          });
        }
      }
    }

    if (warningCandidates.length > 0 && expiredCandidates.length === 0) {
      const sig = warningCandidates.map((w) => w.id).sort().join(',');
      if (shownSlaWarningSessionRef.current !== sig) {
        shownSlaWarningSessionRef.current = sig;
        setReferralSlaWarningModalOpen(true);
      }
    }

    if (expiredCandidates.length > 0) {
      expiredCandidates.forEach((r) => processingSlaReferralIdsRef.current.add(r.id));
      (async () => {
        const nowIso = new Date().toISOString();
        const existingHistory: UserWarningRecord[] = Array.isArray(userProfile.warningsHistory) ? [...userProfile.warningsHistory] : [];
        const existingIds = new Set(existingHistory.map((h) => h.referralId));
        const newlyLostNames: string[] = [];
        const targetMainId = mainAdminUid && mainAdminUid !== currentUid ? mainAdminUid : MAIN_ADMIN_FALLBACK_REFERRER_ID;

        for (const r of expiredCandidates) {
          const createdMs = new Date(r.createdAt).getTime();
          const warnIso = r.warnedAt || new Date(createdMs + REFERRAL_RESPONSE_WINDOW_MS).toISOString();
          const deadlineIso = r.warningDeadlineAt || new Date(createdMs + REFERRAL_RESPONSE_WINDOW_MS + REFERRAL_WARNING_GRACE_MS).toISOString();
          try {
            await updateDoc(doc(db, 'referrals', r.id), {
              referrerId: targetMainId,
              originalReferrerId: r.originalReferrerId || currentUid,
              originalReferrerEmail: (r.originalReferrerEmail || userProfile.email || auth.currentUser?.email || '').slice(0, 128),
              originalReferrerName: (r.originalReferrerName || `${userProfile.name} ${userProfile.surname}`.trim() || 'Referrer').slice(0, 128),
              warnedAt: warnIso,
              warningDeadlineAt: deadlineIso,
              routedToMainAdmin: true,
              routedToMainAdminAt: nowIso,
              forfeitedFromReferrerId: currentUid,
              forfeitReason: 'Missed 24h response window + 5h final warning grace period',
              slaPenalizedAt: nowIso
            });
            const label = r.referredName || r.referredEmail || 'Referral';
            newlyLostNames.push(label);
            if (!existingIds.has(r.id)) {
              existingIds.add(r.id);
              existingHistory.push({
                id: `warn_${r.id}`,
                referralId: r.id,
                referredName: label.slice(0, 128),
                reason: `Failed to respond within 24h + 5h warning period; referral transferred to ${MAIN_ADMIN_DISPLAY_NAME}.`,
                issuedAt: nowIso
              });
            }
          } catch (err) {
            console.warn('SLA forfeiture update error:', err);
            processingSlaReferralIdsRef.current.delete(r.id);
          }
        }

        if (newlyLostNames.length > 0) {
          const nextWarningCount = Math.max(
            (userProfile.warningCount || 0) + newlyLostNames.length,
            existingHistory.length
          );
          const cappedWarnings = Math.min(nextWarningCount, MAX_REFERRAL_WARNINGS);
          const shouldFreeze = nextWarningCount >= MAX_REFERRAL_WARNINGS;
          const nextHistory = existingHistory.slice(-10);
          const frozenReasonMsg = `Account frozen after ${nextWarningCount} warnings for failing to respond to referrals within the 24h + 5h window.`;

          setUserProfile((prev) => ({
            ...prev,
            warningCount: nextWarningCount,
            warningsHistory: nextHistory,
            ...(shouldFreeze ? { isFrozen: true, isLocked: true, frozenAt: nowIso, frozenReason: frozenReasonMsg } : {})
          }));

          if (auth.currentUser) {
            await setDoc(
              doc(db, 'users', currentUid),
              {
                email: userProfile.email || auth.currentUser.email || '',
                warningCount: nextWarningCount,
                warningsHistory: nextHistory,
                ...(shouldFreeze ? { isFrozen: true, isLocked: true, frozenAt: nowIso, frozenReason: frozenReasonMsg } : {})
              },
              { merge: true }
            ).catch(() => {});

            if (shouldFreeze) {
              try {
                const svcSnap = await getDocs(query(collection(db, 'services'), where('userId', '==', currentUid)));
                const offlineOps: Promise<void>[] = [];
                svcSnap.forEach((s) => {
                  offlineOps.push(updateDoc(doc(db, 'services', s.id), { isOnline: false, manuallyOffline: true }));
                });
                if (offlineOps.length > 0) await Promise.all(offlineOps);
              } catch {}
            }
          }

          setReferralSlaWarningModalOpen(false);
          setReferralSlaForfeitModalData({
            lostReferrals: newlyLostNames,
            warningCount: cappedWarnings,
            isNowFrozen: shouldFreeze
          });
        }
      })();
    }
  }, [authResolved, currentUid, isMainAdmin, joinedReferrals, userProfile.warningCount, userProfile.warningsHistory, userProfile.isFrozen, mainAdminUid, nowTickMs]);

  // Enforce registration, enabled-account, rejected-referral & frozen-account gate across all tabs
  useEffect(() => {
    if (!authResolved) return;
    if (!currentUid || !userProfile.isVerified || userProfile.accountDisabled || isReferralRejectedGate || (userProfile.isFrozen && !isMainAdmin)) {
      if (activeTab !== 'profile') {
        setActiveTab('profile');
      }
    }
  }, [authResolved, currentUid, userProfile.isVerified, userProfile.accountDisabled, isReferralRejectedGate, userProfile.isFrozen, isMainAdmin, activeTab]);

  // Load referrer bank transfer details when viewing My Standing
  useEffect(() => {
    const referrerId = userProfile?.referredBy;
    if (!referralsMenuOpen || referralsPhoneSubView !== 'standing' || !referrerId || referrerBankDetails) return;
    let cancelled = false;
    setIsLoadingReferrerBank(true);
    getDoc(doc(db, 'users', referrerId))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          if (data.bankTransferDetails?.accountNumber) {
            setReferrerBankDetails({
              bankName: String(data.bankTransferDetails.bankName || ''),
              accountHolder: String(data.bankTransferDetails.accountHolder || ''),
              accountNumber: String(data.bankTransferDetails.accountNumber || ''),
              routingOrBranchCode: String(data.bankTransferDetails.routingOrBranchCode || ''),
              paymentReference: String(data.bankTransferDetails.paymentReference || ''),
              updatedAt: data.bankTransferDetails.updatedAt
            });
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingReferrerBank(false);
      });
    return () => {
      cancelled = true;
    };
  }, [referralsMenuOpen, referralsPhoneSubView, userProfile?.referredBy, referrerBankDetails]);

  // Real-time synchronization of hireRequests & gig applications for active user
  useEffect(() => {
    if (!currentUid) return;
    const unsub = onSnapshot(collection(db, 'hireRequests'), (snapshot) => {
      const nextAppliedGigIds: string[] = [];
      const nextIncomingApps: HireRequest[] = [];
      const nextPendingSeekerRequests: HireRequest[] = [];
      snapshot.docs.forEach((d) => {
        const row = { id: d.id, ...d.data() } as HireRequest;
        const normalizedRowStatus = String(row.status || '').trim().toLowerCase();
        if (row.requestKind === 'gig_application' && normalizedRowStatus !== 'cancelled' && normalizedRowStatus !== 'declined') {
          if (row.clientId === currentUid && row.serviceId && !nextAppliedGigIds.includes(row.serviceId)) {
            nextAppliedGigIds.push(row.serviceId);
          }
          if (row.serviceProviderId === currentUid) {
            nextIncomingApps.push(row);
          }
        } else if (
          row.requestKind !== 'gig_application' &&
          row.requestKind !== 'market_buy' &&
          row.serviceProviderId === currentUid &&
          normalizedRowStatus === 'pending'
        ) {
          nextPendingSeekerRequests.push(row);
        }
      });
      setAppliedGigIds(nextAppliedGigIds);
      setIncomingGigApplications(nextIncomingApps);
      setPendingSeekerHireRequests(nextPendingSeekerRequests);

      snapshot.docChanges().forEach((change) => {
        const data = { id: change.doc.id, ...change.doc.data() } as HireRequest;
        const isGigApp = data.requestKind === 'gig_application';
        const isMarketBuy = data.requestKind === 'market_buy';
        
        // If current user is client (or GiG applicant, or Market item owner for market_buy)
        if (data.clientId === currentUid) {
          if (data.status === 'pending' && change.type === 'added') {
            const ageMs = Date.now() - new Date(data.createdAt).getTime();
            if (ageMs < 15 * 60 * 1000) {
              setActiveHireRequest(data);
              setWaitingForAccept(true);
            }
          } else if (data.status === 'accepted' || data.status === 'in_progress') {
            setWaitingForAccept(false);
            setActiveHireRequest(data);
            setNearbyGigsDrawerOpen(false);
            if (isMarketBuy) {
              setMarketRequestsDrawerOpen(false);
              setActiveOwnerMarketPopup(null);
              setActiveBuyerMarketAlert(null);
              setSelectedMarketListing(null);
              setFocusedMapMarketItem(null);
            }
            setNavigationActive(true);
            setActiveTab('gigs');
          } else if (data.status === 'declined' && change.type === 'modified') {
            setWaitingForAccept(false);
            setActiveHireRequest(null);
            setCancellationAlert({
              cancelledBy: isMarketBuy ? 'Buyer' : (isGigApp ? 'GiG Poster' : 'Service Provider'),
              reason: isMarketBuy ? 'The buyer cancelled this purchase.' : (isGigApp ? 'The GiG poster declined your application.' : 'The service provider declined this request.')
            });
          } else if (data.status === 'completed') {
            if (activeHireRequestRef.current?.id === data.id || change.type === 'modified') {
              setWaitingForAccept(false);
              setNavigationActive(false);
              setRatingModalOpen(false);
              setActiveHireRequest(null);
              clearNavigationFromMap();
            }
            if (isMarketBuy && data.clientId === currentUid && !dismissedPurchasedRemovalIdsRef.current.has(data.id)) {
              dismissedPurchasedRemovalIdsRef.current.add(data.id);
              const matchingListing = marketListings.find(m => m.id === data.serviceId);
              setPurchasedItemRemovalModal({
                listingId: data.serviceId || '',
                itemTitle: data.serviceName || matchingListing?.title || 'Purchased Item',
                image: matchingListing?.images?.[0] || data.serviceProviderLogo,
                price: matchingListing?.priceOrReward,
                buyerName: data.clientName || 'Buyer'
              });
            }
          } else if (data.status === 'cancelled' && !data.cancelNotified && (change.type === 'modified' || data.cancelledBy === 'service')) {
            setWaitingForAccept(false);
            setNavigationActive(false);
            setActiveHireRequest(null);
            clearNavigationFromMap();
            if (data.cancelledBy === 'service') {
              setCancellationAlert({
                cancelledBy: isMarketBuy ? 'Buyer' : (isGigApp ? 'GiG Poster' : 'Service Provider'),
                reason: data.cancelReason || 'No reason provided'
              });
              updateDoc(doc(db, 'hireRequests', data.id), { cancelNotified: true }).catch(() => {});
            }
          }
        }

        // If current user is the service provider (or GiG poster, or Market buyer for market_buy)
        if (data.serviceProviderId === currentUid) {
          if (data.status === 'pending') {
            setIncomingHireRequest(data);
          } else if (data.status === 'accepted' || data.status === 'in_progress') {
            setIncomingHireRequest(null);
            setActiveHireRequest(data);
            setNearbyGigsDrawerOpen(false);
            if (isMarketBuy) {
              setMarketRequestsDrawerOpen(false);
              setActiveOwnerMarketPopup(null);
              setActiveBuyerMarketAlert(null);
              setSelectedMarketListing(null);
              setFocusedMapMarketItem(null);
            }
            setNavigationActive(true);
            setActiveTab('gigs');
          } else if (data.status === 'completed') {
            if (activeHireRequestRef.current?.id === data.id || change.type === 'modified' || !data.serviceNotified) {
              setIncomingHireRequest(null);
              setNavigationActive(false);
              setActiveHireRequest(null);
              clearNavigationFromMap();
            }
            if (!data.serviceNotified) {
              if (isMarketBuy) {
                setSuccessMessage(`Purchase completed for "${data.serviceName}"! Navigation has ended.`);
                setSuccessModalOpen(true);
              } else {
                setServiceCongratData({
                  requestId: data.id,
                  rating: data.rating || 5,
                  clientName: data.clientName || 'Client',
                  newRating: `${(data.rating || 5).toFixed(1)}`,
                  comment: data.ratingComment
                });
                setServiceCongratModalOpen(true);
              }
              updateDoc(doc(db, 'hireRequests', data.id), { serviceNotified: true }).catch(() => {});
            }
          } else if (data.status === 'cancelled' && !data.cancelNotified && (change.type === 'modified' || data.cancelledBy === 'user')) {
            setNavigationActive(false);
            setActiveHireRequest(null);
            setIncomingHireRequest(null);
            clearNavigationFromMap();
            if (data.cancelledBy === 'user') {
              setCancellationAlert({
                cancelledBy: 'User (Client)',
                reason: data.cancelReason || 'No reason provided'
              });
              updateDoc(doc(db, 'hireRequests', data.id), { cancelNotified: true }).catch(() => {});
            }
          }
        }
      });
    }, (err) => {
      handleRealtimeError(err, 'Hire requests sync error');
    });
    return () => unsub();
  }, [currentUid]);

  // Trigger navigation route plotting when GiGs tab is active
  useEffect(() => {
    if (activeTab === 'gigs' && navigationActive && activeHireRequest) {
      const timer = setTimeout(() => {
        if (!routePolylineRef.current) {
          startNavigationRoute(activeHireRequest);
        }
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [activeTab, navigationActive, activeHireRequest]);

  const stopCamera = () => {
    const activeStream = cameraStreamRef.current || (videoRef.current?.srcObject as MediaStream | null);
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
    }
    cameraStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraLoading(false);
  };

  const attachStreamToVideo = (stream: MediaStream) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }
    videoEl.onloadedmetadata = () => {
      videoEl.play().catch(() => {});
      setCameraActive(true);
      setCameraLoading(false);
    };
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setCameraActive(true);
          setCameraLoading(false);
        })
        .catch(() => {
          if (videoEl.readyState >= 2) {
            setCameraActive(true);
            setCameraLoading(false);
          }
        });
    }
  };

  const startCamera = async () => {
    stopCamera();
    setCameraError(false);
    setCameraErrorMessage('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(true);
      setCameraErrorMessage('This browser does not support live camera access. Use the button below to take or upload a selfie.');
      return;
    }

    setCameraLoading(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
      } catch (primaryErr: any) {
        if (primaryErr?.name === 'OverconstrainedError' || primaryErr?.name === 'TypeError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw primaryErr;
        }
      }

      cameraStreamRef.current = stream;
      if (videoRef.current) {
        attachStreamToVideo(stream);
      }
    } catch (err: any) {
      console.warn('Camera error:', err);
      stopCamera();
      setCameraError(true);
      const errName = String(err?.name || '');
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraErrorMessage('Camera permission was blocked. Allow camera access in your browser site settings and tap Retry Camera, or take a photo below.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraErrorMessage('No camera was detected on this device. Use the button below to upload a clear selfie photo.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setCameraErrorMessage('Your camera is currently in use by another app or tab. Close it and tap Retry Camera.');
      } else {
        setCameraErrorMessage('Camera access is unavailable. Tap Retry Camera or upload a clear selfie photo below.');
      }
    }
  };

  useEffect(() => {
    if (authStep === 'verify_selfie' && !tempSelfie) {
      if (cameraStreamRef.current && videoRef.current) {
        attachStreamToVideo(cameraStreamRef.current);
      } else {
        startCamera();
      }
    } else {
      stopCamera();
    }
    return () => {
      if (authStep !== 'verify_selfie') {
        stopCamera();
      }
    };
  }, [authStep, tempSelfie]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    if (authSubmitting) return;
    setAuthError('');
    setAuthSuccess('');
    setAuthSubmitting(true);
    try {
      const pendingRef = extractReferrerId(manualReferralInput || invitedByUid || localStorage.getItem('osm_pending_referrer_uid') || '');
      if (pendingRef) {
        try {
          localStorage.setItem('osm_pending_referrer_uid', pendingRef);
        } catch {}
      }
      await signInWithGoogleOAuth();
    } catch (err: any) {
      console.warn('Google OAuth Sign-In error:', err);
      const msg = String(err?.message || '');
      if (/provider is not enabled|unsupported provider/i.test(msg)) {
        setAuthError('Google Sign-In is not enabled in the authentication provider settings.');
      } else if (/redirect|mismatch/i.test(msg)) {
        setAuthError('Google Sign-In redirect URL is misconfigured. Please contact support or use email signup.');
      } else {
        setAuthError(msg || 'Google Sign-In failed. Please try again or register with your email.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    setAuthError('');
    setAuthSuccess('');

    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }

    if (!passwordInput) {
      setAuthError('Please enter your password.');
      return;
    }

    if (authMode === 'register') {
      if (passwordInput.length < 6) {
        setAuthError('Password must be at least 6 characters long.');
        return;
      }
      if (confirmPasswordInput && passwordInput !== confirmPasswordInput) {
        setAuthError('Passwords do not match. Please re-enter them carefully.');
        return;
      }
      if (!confirmPasswordInput) {
        setAuthError('Please confirm your password to register.');
        return;
      }
      if (!registerAgreedTerms) {
        setAuthError('Please accept the Terms of Service and acknowledge the Privacy Policy to register.');
        return;
      }

      setAuthSubmitting(true);
      try {
        const result = await signUpWithEmailPassword(auth, cleanEmail, passwordInput);

        if (result.alreadyRegistered) {
          setAuthMode('signin');
          setConfirmPasswordInput('');
          setAuthError('An account with this email is already registered. Please sign in with your password instead.');
          return;
        }

        if (result.needsEmailConfirmation || !result.session) {
          setAuthMode('signin');
          setPasswordInput('');
          setConfirmPasswordInput('');
          setAuthSuccess(`Account created for ${cleanEmail}! Please open the confirmation link we sent to your email inbox, then sign in here.`);
          return;
        }

        if (!result.user) {
          setAuthError('Unable to create account right now. Please try again.');
          return;
        }

        const activeRefUid = extractReferrerId(manualReferralInput || invitedByUid || localStorage.getItem('osm_pending_referrer_uid') || '');
        const validReferrer = activeRefUid && activeRefUid !== result.user.uid ? activeRefUid : undefined;

        const newProfile: UserProfile = {
          email: result.user.email || cleanEmail,
          name: '',
          surname: '',
          location: '',
          contact: '',
          selfieUrl: null,
          idDocumentUploaded: false,
          isVerified: false,
          isLocked: false,
          warningCount: 0,
          isFrozen: false,
          acceptedTermsAt: new Date().toISOString(),
          ...(validReferrer ? { referredBy: validReferrer } : {})
        };
        setUserProfile(newProfile);
        setProfileForm(newProfile);
        await setDoc(doc(db, 'users', result.user.uid), newProfile, { merge: true });
        setConfirmPasswordInput('');
        setAuthStep('verify_selfie');
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (/already registered|already exists/i.test(msg)) {
          setAuthMode('signin');
          setConfirmPasswordInput('');
          setAuthError('This email is already registered. Please sign in with your password instead.');
        } else if (/rate limit|rate exceeded|over_.*rate_limit|security purposes/i.test(msg)) {
          setAuthError('Too many requests. Please wait a minute before trying again, or continue with Google.');
        } else if (/password/i.test(msg)) {
          setAuthError('Please choose a stronger password (at least 6 characters).');
        } else {
          setAuthError(msg || 'Registration failed. Please check your details and try again.');
        }
      } finally {
        setAuthSubmitting(false);
      }
    } else {
      // Sign-in mode
      setAuthSubmitting(true);
      try {
        const userCredential = await signInWithEmailPassword(auth, cleanEmail, passwordInput);
        if (!userCredential.user) {
          setAuthError('Unable to complete sign-in. Please check your credentials and try again.');
          return;
        }
        const userDocRef = doc(db, 'users', userCredential.user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data() as UserProfile;
          setUserProfile(data);
          setProfileForm(data);
          if (data.isVerified) {
            setAuthStep('verified_profile');
            setRegistrationGateNotice('');
            hasAutoRoutedRegisteredRef.current = true;
            welcomeBackShownForSessionRef.current = true;
            setShowTrustBoard(false);
            setWelcomeBackUser({
              name: data.name?.trim() || 'Friend',
              selfieUrl: data.selfieUrl || null
            });
            setWelcomeBackModalOpen(true);
            setActiveTab('gigs');
            return;
          }
        }
        // If not yet verified, direct to verification
        setAuthStep('verify_selfie');
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (/email not confirmed/i.test(msg)) {
          setAuthError('Please confirm your email address first using the link sent to your inbox, then try signing in again.');
        } else if (/rate limit|rate exceeded|over_.*rate_limit|security purposes/i.test(msg)) {
          setAuthError('Too many attempts. Please wait a moment before trying again.');
        } else if (/invalid login credentials|user not found|invalid/i.test(msg)) {
          setAuthError('Incorrect email or password. If you are new to NewGiGs, switch to Register.');
        } else {
          setAuthError(msg || 'Failed to sign in. Please try again.');
        }
      } finally {
        setAuthSubmitting(false);
      }
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setCameraError(true);
      setCameraErrorMessage('Camera preview is still warming up. Tap Retry Camera or wait a moment before capturing.');
      return;
    }

    const canvas = canvasRef.current;
    const rawW = video.videoWidth;
    const rawH = video.videoHeight;
    const maxDim = 480;
    let targetW = rawW;
    let targetH = rawH;
    if (targetW > maxDim || targetH > maxDim) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * maxDim) / targetW);
        targetW = maxDim;
      } else {
        targetW = Math.round((targetW * maxDim) / targetH);
        targetH = maxDim;
      }
    }
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, targetW, targetH);
      ctx.restore();
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      stopCamera();
      setTempSelfie(dataUrl);
    }
  };

  const handleSelfieFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compressed = await compressImageDataUrl(reader.result, 480, 0.82);
        stopCamera();
        setTempSelfie(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  const startReferralResubmission = (mode: 'selfie' | 'id' | 'both') => {
    setResubmitMode(mode);
    setCameraError(false);
    setCameraErrorMessage('');
    if (mode === 'selfie' || mode === 'both') {
      setTempSelfie(null);
    }
    if (mode === 'id' || mode === 'both') {
      setUploadedIdDocs([]);
      setIdFileName('');
    }
    setAuthStep(mode === 'id' ? 'verify_id' : 'verify_selfie');
    setActiveTab('profile');
  };

  const cancelReferralResubmission = () => {
    stopCamera();
    setResubmitMode('none');
    setTempSelfie(null);
    setUploadedIdDocs([]);
    setIdFileName('');
    setAuthStep('verified_profile');
  };

  const syncSelfieToUserListings = async (uid: string, selfieUrl: string) => {
    if (!uid || !selfieUrl || selfieUrl.length >= 400000) return;
    const matchingServiceIds = services.filter((s) => s.userId === uid).map((s) => s.id);
    const matchingMarketIds = marketListings.filter((m) => m.userId === uid).map((m) => m.id);
    if (matchingServiceIds.length > 0) {
      setServices((prev) =>
        prev.map((s) => (s.userId === uid ? { ...s, providerLogo: selfieUrl } : s))
      );
      await Promise.allSettled(
        matchingServiceIds.map((id) => updateDoc(doc(db, 'services', id), { providerLogo: selfieUrl }))
      );
    }
    if (matchingMarketIds.length > 0) {
      setMarketListings((prev) =>
        prev.map((m) => (m.userId === uid ? { ...m, providerLogo: selfieUrl } : m))
      );
      await Promise.allSettled(
        matchingMarketIds.map((id) => updateDoc(doc(db, 'marketListings', id), { providerLogo: selfieUrl }))
      );
    }
  };

  const submitReferralResubmission = async (opts: {
    newSelfieDataOrUrl?: string;
    newIdDocs?: ReferralIdDocument[];
    item: 'selfie' | 'id_documents' | 'both';
  }) => {
    if (!auth.currentUser || !myReferralRecord || isResubmittingVerification) return;
    setIsResubmittingVerification(true);
    try {
      const uid = auth.currentUser.uid;
      let nextSelfieUrl = myReferralRecord.selfieUrl;
      let nextIdDocs = myReferralRecord.idDocuments || [];
      const userUpdates: Partial<UserProfile> = {};

      if (opts.newSelfieDataOrUrl) {
        let uploadedSelfie = opts.newSelfieDataOrUrl;
        if (uploadedSelfie.startsWith('data:')) {
          uploadedSelfie = await uploadProfilePictureToStorage(uid, uploadedSelfie, 'referral_selfie.jpg');
        }
        nextSelfieUrl = uploadedSelfie;
        userUpdates.selfieUrl = uploadedSelfie;
      }

      if (opts.newIdDocs && opts.newIdDocs.length > 0) {
        nextIdDocs = await Promise.all(
          opts.newIdDocs.slice(0, 3).map(async (idDoc) => ({
            ...idDoc,
            dataUrl: idDoc.dataUrl.startsWith('data:')
              ? await uploadDocumentToStorage(uid, 'id-documents', idDoc.dataUrl, idDoc.name, idDoc.fileType)
              : idDoc.dataUrl,
          }))
        );
        userUpdates.idDocumentUploaded = true;
      }

      if (Object.keys(userUpdates).length > 0) {
        const mergedProfile: UserProfile = { ...userProfile, ...userUpdates };
        setUserProfile(mergedProfile);
        try {
          localStorage.setItem(`osm_user_profile_cache_${uid}`, JSON.stringify(mergedProfile));
        } catch {}
        await setDoc(doc(db, 'users', uid), mergedProfile, { merge: true });
        if (userUpdates.selfieUrl) {
          void syncSelfieToUserListings(uid, userUpdates.selfieUrl);
        }
      }

      const resubmittedAt = new Date().toISOString();
      const nextCount = (myReferralRecord.resubmissionCount || 0) + 1;
      const currentPartStatuses = resolveReferralItemStatuses(myReferralRecord);
      const nextSelfieStatus: 'pending' | 'approved' | 'rejected' =
        opts.item === 'selfie' || opts.item === 'both'
          ? 'pending'
          : currentPartStatuses.selfieStatus === 'approved'
            ? 'approved'
            : 'pending';
      const nextIdStatus: 'pending' | 'approved' | 'rejected' =
        opts.item === 'id_documents' || opts.item === 'both'
          ? 'pending'
          : currentPartStatuses.idStatus === 'approved'
            ? 'approved'
            : 'pending';
      const updatePayload: Partial<ReferralJoin> = {
        selfieUrl: nextSelfieUrl,
        idDocuments: nextIdDocs,
        referredName: `${userProfile.name} ${userProfile.surname}`.trim() || myReferralRecord.referredName || (userProfile.email ? userProfile.email.split('@')[0] : 'Referral'),
        referredLocation: (userProfile.location || myReferralRecord.referredLocation || '').slice(0, 256),
        referredContact: (userProfile.contact || myReferralRecord.referredContact || '').slice(0, 64),
        status: 'pending',
        selfieStatus: nextSelfieStatus,
        idStatus: nextIdStatus,
        rejectionReason: '',
        previousRejectionReason: myReferralRecord.rejectionReason || '',
        resubmittedAt,
        resubmissionCount: nextCount,
        resubmittedItem: opts.item,
        reviewedAt: '',
      };

      await updateDoc(doc(db, 'referrals', myReferralRecord.id || uid), updatePayload);

      setMyReferralRecord((prev) => (prev ? { ...prev, ...updatePayload } : prev));
      stopCamera();
      setResubmitMode('none');
      setTempSelfie(null);
      setUploadedIdDocs([]);
      setIdFileName('');
      setAuthStep('verified_profile');
      const label =
        opts.item === 'selfie'
          ? 'Your new face selfie has been resubmitted'
          : opts.item === 'id_documents'
            ? 'Your updated ID documents have been resubmitted'
            : 'Your new face selfie and ID documents have been resubmitted';
      setSuccessMessage(`${label}. Your referral is now back under review.`);
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${auth.currentUser.uid}`);
    } finally {
      setIsResubmittingVerification(false);
    }
  };

  const handleSelfieSubmit = async () => {
    if (!tempSelfie || isResubmittingVerification) return;
    if (resubmitMode === 'selfie') {
      await submitReferralResubmission({
        newSelfieDataOrUrl: tempSelfie,
        item: 'selfie',
      });
      return;
    }

    let finalSelfieUrl = tempSelfie;
    if (auth.currentUser) {
      finalSelfieUrl = await uploadProfilePictureToStorage(auth.currentUser.uid, tempSelfie, 'selfie.jpg');
    }
    const updated = { ...userProfile, selfieUrl: finalSelfieUrl };
    setUserProfile(updated);
    if (auth.currentUser) {
      await setDoc(doc(db, 'users', auth.currentUser.uid), updated, { merge: true });
      void syncSelfieToUserListings(auth.currentUser.uid, finalSelfieUrl);
    }
    setAuthStep('verify_id');
  };

  const handleIdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newDocs: ReferralIdDocument[] = [...uploadedIdDocs];
    for (let i = 0; i < files.length && newDocs.length < 3; i++) {
      const file = files[i];
      if (file.type.startsWith('image/')) {
        const rawDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.readAsDataURL(file);
        });
        if (rawDataUrl) {
          let compressed = await compressImageDataUrl(rawDataUrl, 1024, 0.74);
          if (compressed.length > 440000) {
            compressed = await compressImageDataUrl(rawDataUrl, 720, 0.62);
          }
          newDocs.push({
            name: file.name.slice(0, 128),
            fileType: 'image/jpeg',
            dataUrl: compressed
          });
        }
      } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        if (file.size > 320 * 1024) {
          alert(`PDF "${file.name}" is larger than 320KB. Please upload a smaller PDF or a photo (JPG/PNG) of your ID document.`);
          continue;
        }
        const pdfDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.readAsDataURL(file);
        });
        if (pdfDataUrl && pdfDataUrl.length <= 450000) {
          newDocs.push({
            name: file.name.slice(0, 128),
            fileType: 'application/pdf',
            dataUrl: pdfDataUrl
          });
        }
      }
    }

    if (newDocs.length > 0) {
      setUploadedIdDocs(newDocs);
      setIdFileName(newDocs.map(d => d.name).join(', '));
      const updated = { ...userProfile, idDocumentUploaded: true };
      setUserProfile(updated);
      if (auth.currentUser) {
        await setDoc(doc(db, 'users', auth.currentUser.uid), updated, { merge: true });
      }
    }
  };

  const handleRemoveIdDoc = (idx: number) => {
    const next = uploadedIdDocs.filter((_, i) => i !== idx);
    setUploadedIdDocs(next);
    setIdFileName(next.map(d => d.name).join(', '));
    setUserProfile(prev => ({ ...prev, idDocumentUploaded: next.length > 0 }));
  };

  const handleFinalVerificationSubmit = async () => {
    if (isResubmittingVerification) return;
    if (resubmitMode === 'id' || resubmitMode === 'both') {
      if (uploadedIdDocs.length === 0) return;
      await submitReferralResubmission({
        newSelfieDataOrUrl: resubmitMode === 'both' ? (userProfile.selfieUrl || tempSelfie || undefined) : undefined,
        newIdDocs: uploadedIdDocs,
        item: resubmitMode === 'both' ? 'both' : 'id_documents',
      });
      return;
    }

    const effectiveReferrerId = extractReferrerId(
      userProfile.referredBy || manualReferralInput || invitedByUid || localStorage.getItem('osm_pending_referrer_uid') || ''
    );
    const validReferrerId = auth.currentUser && effectiveReferrerId && effectiveReferrerId !== auth.currentUser.uid
      ? effectiveReferrerId
      : '';

    const updated: UserProfile = {
      ...userProfile,
      isVerified: true,
      idDocumentUploaded: uploadedIdDocs.length > 0,
      ...(validReferrerId ? { referredBy: validReferrerId } : {})
    };
    setUserProfile(updated);

    if (auth.currentUser) {
      const uid = auth.currentUser.uid;
      let storedSelfieUrl = updated.selfieUrl;
      if (storedSelfieUrl && storedSelfieUrl.startsWith('data:')) {
        storedSelfieUrl = await uploadProfilePictureToStorage(uid, storedSelfieUrl, 'selfie.jpg');
      }
      const persistedProfile: UserProfile = {
        ...updated,
        selfieUrl: storedSelfieUrl,
      };
      setUserProfile(persistedProfile);

      try {
        localStorage.setItem(`osm_user_profile_cache_${uid}`, JSON.stringify(persistedProfile));
      } catch {}
      try {
        await setDoc(doc(db, 'users', uid), persistedProfile, { merge: true });
      } catch (err) {
        handleDbError(err, DbOperationType.WRITE, `users/${uid}`);
      }
      if (storedSelfieUrl) {
        void syncSelfieToUserListings(uid, storedSelfieUrl);
      }

      // Attach referral face selfie & ID documents so the referrer (and main account Lucihanomatthews@gmail.com) can review
      if (validReferrerId && uploadedIdDocs.length > 0) {
        let attachedSelfie = storedSelfieUrl || tempSelfie || '';
        if (attachedSelfie.startsWith('data:')) {
          attachedSelfie = await uploadProfilePictureToStorage(uid, attachedSelfie, 'referral_selfie.jpg');
        }
        const storedIdDocs = await Promise.all(
          uploadedIdDocs.slice(0, 3).map(async (idDoc) => ({
            ...idDoc,
            dataUrl: await uploadDocumentToStorage(uid, 'id-documents', idDoc.dataUrl, idDoc.name, idDoc.fileType),
          }))
        );

        let origRefEmail = '';
        let origRefName = '';
        try {
          const refOwnerSnap = await getDoc(doc(db, 'users', validReferrerId));
          if (refOwnerSnap.exists()) {
            const refOwnerData = refOwnerSnap.data() as UserProfile;
            origRefEmail = (refOwnerData.email || '').slice(0, 128);
            origRefName = `${refOwnerData.name || ''} ${refOwnerData.surname || ''}`.trim().slice(0, 128);
          }
        } catch {}
        const safeSelfie = attachedSelfie || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
        const referralPayload: Omit<ReferralJoin, 'id'> = {
          referrerId: validReferrerId,
          originalReferrerId: validReferrerId,
          ...(origRefEmail ? { originalReferrerEmail: origRefEmail } : {}),
          ...(origRefName ? { originalReferrerName: origRefName } : {}),
          referredUserId: uid,
          referredName: `${persistedProfile.name} ${persistedProfile.surname}`.trim() || (persistedProfile.email ? persistedProfile.email.split('@')[0] : 'New Referral'),
          referredEmail: (persistedProfile.email || auth.currentUser.email || 'unknown@user').slice(0, 128),
          referredLocation: (persistedProfile.location || '').slice(0, 256),
          referredContact: (persistedProfile.contact || '').slice(0, 64),
          selfieUrl: safeSelfie,
          idDocuments: storedIdDocs,
          status: 'pending',
          rejectionReason: '',
          createdAt: new Date().toISOString()
        };
        try {
          await setDoc(doc(db, 'referrals', uid), referralPayload);
          localStorage.removeItem('osm_pending_referrer_uid');
        } catch (err) {
          handleDbError(err, DbOperationType.WRITE, `referrals/${uid}`);
        }
      }
    }

    setAuthStep('verified_profile');
    setProfileForm(updated);
    setRegistrationGateNotice('');
    hasAutoRoutedRegisteredRef.current = true;
    setSuccessMessage(
      validReferrerId
        ? 'Verification complete! Your face selfie and ID documents have been submitted to your referrer for approval.'
        : 'Verification complete! Congratulations on setting up your verified profile.'
    );
    setSuccessModalOpen(true);
  };

  // Initialize Map once when GiGs tab becomes active (attach zoomend for marker scaling & separation)
  useEffect(() => {
    if (activeTab !== 'gigs') return;

    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      const initialCenter = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])
        ? userLatLng
        : defaultCenter;

      if (!mapInstanceRef.current) {
        const focusCenter = pendingMapFocusRef.current && isFinite(pendingMapFocusRef.current[0]) && isFinite(pendingMapFocusRef.current[1])
          ? pendingMapFocusRef.current
          : initialCenter;
        const map = L.map(mapContainerRef.current, {
          zoomControl: false,
          attributionControl: false,
        }).setView(focusCenter, pendingMapFocusRef.current ? 16 : defaultZoom);
        pendingMapFocusRef.current = null;

        const tileUrl = isSatellite
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

        const tileLayer = L.tileLayer(tileUrl, {
          maxZoom: 19,
          subdomains: ['a', 'b', 'c'],
        }).addTo(map);

        map.on('zoomend', () => {
          updateAllMapMarkersRef.current();
        });

        tileLayerRef.current = tileLayer;
        mapInstanceRef.current = map;
      } else {
        mapInstanceRef.current.invalidateSize();
        const focusTarget = pendingMapFocusRef.current;
        if (focusTarget && isFinite(focusTarget[0]) && isFinite(focusTarget[1])) {
          pendingMapFocusRef.current = null;
          try {
            mapInstanceRef.current.setView(focusTarget, 16);
          } catch {}
        }
      }

      updateAllMapMarkersRef.current();
    }, 100);

    return () => clearTimeout(timer);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'gigs') return;
    const timer = setTimeout(() => {
      updateAllMapMarkersRef.current();
    }, 90);
    return () => clearTimeout(timer);
  }, [activeTab, services, marketListings, userLatLng, nearbyMilesRadius, searchedAreaFilter, userCountryCode, gigsShowAll, nowTickMs, navigationActive, userProfile.selfieUrl, isUserProfileVerifiedBadge, verifiedUserIdSet]);

  // Auto-advance slideshow for Market item pins on the map AND the focused map slideshow preview card
  useEffect(() => {
    if (activeTab !== 'gigs') return;
    const tickRef = { count: 0 };
    const interval = setInterval(() => {
      tickRef.count += 1;
      setMapSlideIndex(prev => prev + 1);
      marketListings.forEach(item => {
        if (item.type !== 'market' || !item.images || item.images.length <= 1) return;
        const total = Math.min(4, item.images.length);
        const activeIdx = tickRef.count % total;
        const slideImgs = document.querySelectorAll(`.market-map-slide-${item.id}`);
        slideImgs.forEach((el, idx) => {
          (el as HTMLElement).style.opacity = idx === activeIdx ? '1' : '0';
        });
        const badgeEl = document.querySelector(`.market-map-badge-${item.id}`);
        if (badgeEl) {
          badgeEl.textContent = `${activeIdx + 1}/${total}`;
        }
      });
    }, 2200);
    return () => clearInterval(interval);
  }, [activeTab, marketListings]);

  // Auto-advance slideshow in the Market Item Full Board Modal
  useEffect(() => {
    setBoardSlideIndex(0);
  }, [selectedMarketListing?.id]);

  useEffect(() => {
    if (!selectedMarketListing?.images || selectedMarketListing.images.length <= 1) return;
    const total = Math.min(4, selectedMarketListing.images.length);
    const interval = setInterval(() => {
      setBoardSlideIndex(prev => (prev + 1) % total);
    }, 3000);
    return () => clearInterval(interval);
  }, [selectedMarketListing?.id, selectedMarketListing?.images?.length]);

  // Helper: Check if a listing/service matches a searched location by distance OR name
  const matchesSearchedArea = (
    lat: number,
    lng: number,
    locationText: string,
    area: { lat: number; lng: number; shortName: string; fullName: string }
  ): boolean => {
    if (isFinite(lat) && isFinite(lng)) {
      const dist = calculateDistanceMiles(area.lat, area.lng, lat, lng);
      if (dist <= nearbyMilesRadius) return true;
    }
    const locLower = (locationText || '').toLowerCase();
    const shortLower = area.shortName.toLowerCase();
    if (shortLower && locLower.includes(shortLower)) return true;
    const parts = area.fullName
      .split(',')
      .map(p => p.trim().toLowerCase())
      .filter(p => p.length >= 3)
      .slice(0, 2);
    return parts.some(p => locLower.includes(p));
  };

  // Unified Map Marker Layout: scales smaller on zoom-out, filters nearby services by user miles,
  // and runs pixel-space collision separation so services & market items NEVER touch each other.
  const updateAllMapMarkers = () => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    Object.values(serviceMarkersRef.current).forEach(m => m.remove());
    serviceMarkersRef.current = {};
    Object.values(marketMarkersRef.current).forEach(m => m.remove());
    marketMarkersRef.current = {};

    if (navigationActive) {
      if (markerRef.current && map.hasLayer(markerRef.current)) {
        try { map.removeLayer(markerRef.current); } catch {}
      }
      if (accuracyCircleRef.current && map.hasLayer(accuracyCircleRef.current)) {
        try { map.removeLayer(accuracyCircleRef.current); } catch {}
      }
      if (searchAreaMarkerRef.current && map.hasLayer(searchAreaMarkerRef.current)) {
        try { map.removeLayer(searchAreaMarkerRef.current); } catch {}
      }
      return;
    }

    if (markerRef.current && !map.hasLayer(markerRef.current)) {
      try { markerRef.current.addTo(map); } catch {}
    }
    if (accuracyCircleRef.current && !map.hasLayer(accuracyCircleRef.current)) {
      try { accuracyCircleRef.current.addTo(map); } catch {}
    }
    if (searchAreaMarkerRef.current && !map.hasLayer(searchAreaMarkerRef.current)) {
      try { searchAreaMarkerRef.current.addTo(map); } catch {}
    }

    const currentZoom = map.getZoom();
    const scale = getMarkerScaleForZoom(currentZoom);

    // 1. Filter online services nearby user location (or searched location if user opted in)
    const activeServiceCenter: [number, number] | null = searchedAreaFilter
      ? [searchedAreaFilter.lat, searchedAreaFilter.lng]
      : userLatLng;

    const visibleServices = services.filter(service => {
      const isGig = isGigPostItem(service);
      const isLive = isGig
        ? (service.manuallyOffline !== true && isGigScheduleDue(service, Math.max(nowTickMs, Date.now())))
        : service.isOnline !== false;
      if (!isLive) return false;
      const sLat = Number(service.lat);
      const sLng = Number(service.lng);
      if (!isFinite(sLat) || !isFinite(sLng)) return false;

      if (searchedAreaFilter) {
        return matchesSearchedArea(sLat, sLng, service.location, searchedAreaFilter);
      }
      if (isGig && gigsShowAll) return true;
      if (activeServiceCenter && isFinite(activeServiceCenter[0]) && isFinite(activeServiceCenter[1])) {
        const distMiles = calculateDistanceMiles(activeServiceCenter[0], activeServiceCenter[1], sLat, sLng);
        return distMiles <= nearbyMilesRadius;
      }
      return true;
    });

    // 2. Filter market items (filter to searched location when area filter is active)
    const visibleMarketItems = marketListings.filter(item => {
      if (item.type !== 'market') return false;
      const mLat = Number(item.lat);
      const mLng = Number(item.lng);
      if (!isFinite(mLat) || !isFinite(mLng)) return false;

      if (searchedAreaFilter) {
        return matchesSearchedArea(mLat, mLng, item.location, searchedAreaFilter);
      }
      return true;
    });

    type LayoutNode = {
      kind: 'service' | 'market';
      id: string;
      x: number;
      y: number;
      radius: number;
      service?: ServiceItem;
      item?: MarketListing;
    };

    const nodes: LayoutNode[] = [];
    const svcWidth = Math.max(18, Math.round(50 * scale));
    const svcHeight = Math.max(22, Math.round(58 * scale));
    const mktWidth = Math.max(20, Math.round(52 * scale));
    const mktHeight = Math.max(24, Math.round(60 * scale));
    const svcRadius = Math.max(svcWidth, svcHeight) * 0.54;
    const mktRadius = Math.max(mktWidth, mktHeight) * 0.54;

    try {
      visibleServices.forEach((service) => {
        const pt = map.latLngToLayerPoint([Number(service.lat), Number(service.lng)]);
        nodes.push({
          kind: 'service',
          id: service.id,
          x: pt.x,
          y: pt.y,
          radius: svcRadius,
          service,
        });
      });

      visibleMarketItems.forEach((item) => {
        const pt = map.latLngToLayerPoint([Number(item.lat), Number(item.lng)]);
        nodes.push({
          kind: 'market',
          id: item.id,
          x: pt.x,
          y: pt.y,
          radius: mktRadius,
          item,
        });
      });

      const userPt = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])
        ? map.latLngToLayerPoint(userLatLng)
        : null;
      const userAvoidRadius = 24;
      const minGapPx = Math.max(6, Math.round(10 * scale));

      // Seed tiny deterministic spiral offsets for exact-duplicate coordinates so repulsion resolves cleanly
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          if (Math.hypot(dx, dy) < 1) {
            const angle = (j * 2.39996) % (Math.PI * 2);
            nodes[j].x += Math.cos(angle) * 4;
            nodes[j].y += Math.sin(angle) * 4;
          }
        }
      }

      // Iterative collision separation in screen pixels so NO two markers touch
      const iterations = 28;
      for (let iter = 0; iter < iterations; iter++) {
        let moved = false;
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let dist = Math.hypot(dx, dy);
            const requiredDist = a.radius + b.radius + minGapPx;
            if (dist < requiredDist) {
              if (dist < 0.01) {
                const angle = ((i + 1) * 1.9 + j * 2.3) % (Math.PI * 2);
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                dist = 1;
              }
              const overlap = (requiredDist - dist) * 0.55;
              const ux = dx / dist;
              const uy = dy / dist;
              a.x -= ux * overlap;
              a.y -= uy * overlap;
              b.x += ux * overlap;
              b.y += uy * overlap;
              moved = true;
            }
          }

          if (userPt) {
            const a = nodes[i];
            let dx = a.x - userPt.x;
            let dy = a.y - userPt.y;
            let dist = Math.hypot(dx, dy);
            const requiredUserDist = a.radius + userAvoidRadius + minGapPx;
            if (dist < requiredUserDist) {
              if (dist < 0.01) {
                const angle = (i * 2.39996) % (Math.PI * 2);
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                dist = 1;
              }
              const push = requiredUserDist - dist;
              a.x += (dx / dist) * push;
              a.y += (dy / dist) * push;
              moved = true;
            }
          }
        }
        if (!moved) break;
      }
    } catch {
      // Fallback if map pane is not yet mounted
    }

    // 3. Render scaled, non-touching markers
    nodes.forEach((node) => {
      let resolvedLatLng: L.LatLng;
      try {
        resolvedLatLng = map.layerPointToLatLng(L.point(node.x, node.y));
      } catch {
        const fallbackLat = node.kind === 'service' ? Number(node.service?.lat) : Number(node.item?.lat);
        const fallbackLng = node.kind === 'service' ? Number(node.service?.lng) : Number(node.item?.lng);
        resolvedLatLng = L.latLng(fallbackLat, fallbackLng);
      }

      if (node.kind === 'service' && node.service) {
        const service = node.service;
        const innerImg = Math.max(14, Math.round(44 * scale));
        const borderW = Math.max(1.5, Number((2.5 * scale).toFixed(1)));
        const dotSize = Math.max(6, Math.round(12 * scale));
        const arrowSide = Math.max(3, Math.round(6 * scale));
        const arrowTop = Math.max(4, Math.round(8 * scale));
        const fontPx = Math.max(8, Math.round(15 * scale));
        const serviceInitials = service.name ? service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'SR';
        const ownerUidForMap = currentUid || auth.currentUser?.uid || '';
        const currentSelfieForMap = userProfileRef.current?.selfieUrl || '';
        const effectiveServiceLogo = (service.userId && service.userId === ownerUidForMap && currentSelfieForMap)
          ? currentSelfieForMap
          : service.providerLogo;
        const avatarHtml = effectiveServiceLogo
          ? `<img src="${String(effectiveServiceLogo).replace(/"/g, '&quot;')}" style="width: ${innerImg}px; height: ${innerImg}px; border-radius: 50%; object-fit: cover; display: block;" />`
          : `<div style="width: ${innerImg}px; height: ${innerImg}px; border-radius: 50%; background: linear-gradient(135deg, #2563eb, #1e40af); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: ${fontPx}px; font-weight: 800;">${serviceInitials}</div>`;

        const isGigPin = isGigPostItem(service);
        const pinAccent = isGigPin ? '#16a34a' : '#2563eb';
        const gigBadgeHtml = isGigPin && scale >= 0.55
          ? `<div style="position: absolute; top: -7px; left: 50%; transform: translateX(-50%); background: #15803d; color: #ffffff; font-size: ${Math.max(8, Math.round(9 * scale))}px; font-weight: 800; padding: 1px 6px; border-radius: 9999px; border: 1.5px solid #ffffff; box-shadow: 0 2px 6px rgba(22,163,74,0.45); line-height: 1.2; white-space: nowrap; z-index: 3;">GiG</div>`
          : '';
        const seekerGadgetHtml = !isGigPin && scale >= 0.5
          ? `<div style="position: absolute; bottom: -2px; right: -2px; width: ${Math.max(14, Math.round(18 * scale))}px; height: ${Math.max(14, Math.round(18 * scale))}px; border-radius: 50%; background: #0f172a; color: #38bdf8; border: 1.5px solid #ffffff; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 5px rgba(0,0,0,0.35); z-index: 3;" title="Supporting Service Gadget">
               <svg viewBox="0 0 24 24" width="${Math.max(8, Math.round(10 * scale))}" height="${Math.max(8, Math.round(10 * scale))}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
             </div>`
          : '';
        const isOwnerSvcMap = Boolean(service.userId && service.userId === ownerUidForMap);
        const isServiceVerifiedMap = isOwnerSvcMap
          ? userVerifiedRef.current
          : Boolean(service.providerVerified || (service.userId && verifiedUserIdSetRef.current.has(service.userId)));
        const serviceVerifiedBadgeHtml = isServiceVerifiedMap && scale >= 0.45
          ? buildGreenVerifiedBadgeHtml(Math.max(12, Math.round(16 * scale)), -2)
          : '';
        const serviceIcon = L.divIcon({
          className: 'custom-service-logo-marker',
          html: `
            <div style="position: relative; width: ${svcWidth}px; height: ${svcHeight}px; display: flex; flex-direction: column; align-items: center; cursor: pointer; overflow: visible;">
              ${gigBadgeHtml}
              <div class="${isGigPin ? 'gig-green-glow' : ''}" style="position: relative; width: ${svcWidth}px; height: ${svcWidth}px; border-radius: 50%; padding: ${Math.max(1, Math.round(2 * scale))}px; background: #ffffff; border: ${borderW}px solid ${pinAccent}; box-shadow: ${isGigPin ? '0 0 16px rgba(22, 163, 74, 0.75)' : '0 4px 12px rgba(15, 23, 42, 0.42)'}; display: flex; align-items: center; justify-content: center; overflow: hidden; box-sizing: border-box;">
                ${avatarHtml}
                ${seekerGadgetHtml}
              </div>
              ${serviceVerifiedBadgeHtml ? `<div style="position: absolute; bottom: ${arrowTop - 1}px; right: -2px; z-index: 6;">${serviceVerifiedBadgeHtml.replace(/bottom: -?\d+px; right: -?\d+px;/, 'bottom: 0px; right: 0px;')}</div>` : `<div style="position: absolute; top: ${isGigPin ? 2 : 0}px; right: 0px; width: ${dotSize}px; height: ${dotSize}px; border-radius: 50%; background-color: #16a34a; border: ${Math.max(1, Math.round(2 * scale))}px solid #ffffff; box-shadow: 0 1px 4px rgba(0,0,0,0.3); z-index: 2;"></div>`}
              <div style="width: 0; height: 0; border-left: ${arrowSide}px solid transparent; border-right: ${arrowSide}px solid transparent; border-top: ${arrowTop}px solid ${pinAccent}; margin-top: -1px;"></div>
            </div>
          `,
          iconSize: [svcWidth, svcHeight],
          iconAnchor: [Math.round(svcWidth / 2), svcHeight],
        });

        const marker = L.marker(resolvedLatLng, { icon: serviceIcon }).addTo(map);
        marker.bindTooltip(`${isGigPin ? 'GiG: ' : ''}${service.name} • ${service.trade}`, {
          direction: 'top',
          offset: [0, -svcHeight + 2],
        });
        marker.on('click', () => {
          playClickSound();
          setSelectedServiceProfile(service);
        });
        serviceMarkersRef.current[service.id] = marker;
      } else if (node.kind === 'market' && node.item) {
        const item = node.item;
        const innerSize = Math.max(16, Math.round(46 * scale));
        const outerRadius = Math.max(5, Math.round(14 * scale));
        const innerRadius = Math.max(4, Math.round(10 * scale));
        const borderW = Math.max(1.5, Number((2.5 * scale).toFixed(1)));
        const arrowSide = Math.max(3, Math.round(6 * scale));
        const arrowTop = Math.max(4, Math.round(8 * scale));
        const showCounterBadge = scale >= 0.65;
        const imgs = (item.images || []).slice(0, 4);
        const thumbHtml = imgs.length > 0
          ? `
            <div style="position: relative; width: ${innerSize}px; height: ${innerSize}px; border-radius: ${innerRadius}px; overflow: hidden;">
              ${imgs.map((src, idx) => `
                <img
                  src="${src}"
                  class="market-map-slide-${item.id}"
                  style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; opacity: ${idx === 0 ? 1 : 0}; transition: opacity 0.45s ease;"
                />
              `).join('')}
              ${imgs.length > 1 && showCounterBadge ? `<span class="market-map-badge-${item.id}" style="position: absolute; bottom: 2px; right: 2px; background: rgba(15, 23, 42, 0.8); color: #ffffff; font-size: ${Math.max(7, Math.round(9 * scale))}px; font-weight: 800; line-height: 1; padding: 2px 3px; border-radius: 4px; z-index: 2;">1/${imgs.length}</span>` : ''}
            </div>
          `
          : `<div style="width: ${innerSize}px; height: ${innerSize}px; border-radius: ${innerRadius}px; background: linear-gradient(135deg, #059669, #047857); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: ${Math.max(10, Math.round(20 * scale))}px; font-weight: 800;">🛍️</div>`;

        const ownerUidForMarketMap = currentUid || auth.currentUser?.uid || '';
        const currentSelfieForMarketMap = userProfileRef.current?.selfieUrl || '';
        const effectiveSellerLogo = (item.userId && item.userId === ownerUidForMarketMap && currentSelfieForMarketMap)
          ? currentSelfieForMarketMap
          : item.providerLogo;
        const isOwnerMktMap = Boolean(item.userId && item.userId === ownerUidForMarketMap);
        const isSellerVerifiedMap = isOwnerMktMap
          ? userVerifiedRef.current
          : Boolean(item.providerVerified || (item.userId && verifiedUserIdSetRef.current.has(item.userId)));
        const sellerBadgeSize = Math.max(14, Math.round(20 * scale));
        const sellerAvatarBadgeHtml = effectiveSellerLogo && scale >= 0.55
          ? `<div style="position: absolute; top: -5px; left: -5px; width: ${sellerBadgeSize}px; height: ${sellerBadgeSize}px; z-index: 4; overflow: visible;"><img src="${String(effectiveSellerLogo).replace(/"/g, '&quot;')}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover; border: 2px solid #ffffff; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.35); background: #ffffff; display: block;" />${isSellerVerifiedMap ? buildGreenVerifiedBadgeHtml(Math.max(9, Math.round(sellerBadgeSize * 0.54)), -3) : ''}</div>`
          : '';

        const marketIcon = L.divIcon({
          className: 'custom-market-item-marker',
          html: `
            <div style="position: relative; width: ${mktWidth}px; height: ${mktHeight}px; display: flex; flex-direction: column; align-items: center; cursor: pointer; overflow: visible;">
              ${sellerAvatarBadgeHtml}
              <div style="width: ${mktWidth}px; height: ${mktWidth}px; border-radius: ${outerRadius}px; padding: ${Math.max(1, Math.round(2 * scale))}px; background: #ffffff; border: ${borderW}px solid #059669; box-shadow: 0 4px 12px rgba(5, 150, 105, 0.42); display: flex; align-items: center; justify-content: center; overflow: hidden; box-sizing: border-box;">
                ${thumbHtml}
              </div>
              <div style="width: 0; height: 0; border-left: ${arrowSide}px solid transparent; border-right: ${arrowSide}px solid transparent; border-top: ${arrowTop}px solid #059669; margin-top: -1px;"></div>
            </div>
          `,
          iconSize: [mktWidth, mktHeight],
          iconAnchor: [Math.round(mktWidth / 2), mktHeight],
        });

        const marker = L.marker(resolvedLatLng, { icon: marketIcon }).addTo(map);
        const formattedTooltipPrice = formatPriceWithCurrencySymbol(item.priceOrReward, activeCurrency, item.currencyCode);
        marker.bindTooltip(`${item.title}${formattedTooltipPrice ? ` • ${formattedTooltipPrice}` : ''}`, {
          direction: 'top',
          offset: [0, -mktHeight + 2],
        });
        marker.on('click', () => {
          playClickSound();
          setMapSlideIndex(0);
          setFocusedMapMarketItem(item);
          setSelectedMarketListing(item);
        });
        marketMarkersRef.current[item.id] = marker;
      }
    });
  };

  updateAllMapMarkersRef.current = updateAllMapMarkers;

  // Switch between Standard OSM and Free Esri Satellite Tiles
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const tileUrl = isSatellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const newLayer = L.tileLayer(tileUrl, {
      maxZoom: 19,
      subdomains: ['a', 'b', 'c'],
    }).addTo(map);

    tileLayerRef.current = newLayer;
  }, [isSatellite]);

  // Update user marker icon whenever selfie or name changes
  useEffect(() => {
    if (markerRef.current && userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])) {
      const avatarHtml = userProfile.selfieUrl
        ? `<img src="${String(userProfile.selfieUrl).replace(/"/g, '&quot;')}" style="position: relative; z-index: 2; width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 2px solid #ffffff; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.3); flex-shrink: 0; display: block;" />`
        : `<div style="position: relative; z-index: 2; width: 36px; height: 36px; background-color: #2563eb; color: white; border: 2px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 13px; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.3); flex-shrink: 0;">${initials}</div>`;

      const userBadgeHtml = isUserProfileVerifiedBadge ? buildGreenVerifiedBadgeHtml(15, 1) : '';
      const customIcon = L.divIcon({
        className: 'custom-user-location-marker',
        html: `
          <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;">
            <div style="position: absolute; width: 48px; height: 48px; background-color: #3b82f6; border-radius: 50%; opacity: 0.3; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            ${avatarHtml}
            ${userBadgeHtml}
          </div>
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 24],
      });
      markerRef.current.setIcon(customIcon);
      markerRef.current.bindPopup(`<b>Your Location (${userProfile.name} ${userProfile.surname})</b>`);
    }
  }, [userProfile.selfieUrl, userProfile.name, userProfile.surname, initials, userLatLng, isUserProfileVerifiedBadge]);

  // Geolocation tracking with user's face selfie logo on map marker
  useEffect(() => {
    if (!navigator.geolocation) return;

    const updateMapMarker = (lat: number, lng: number, accuracy: number, panTo = false) => {
      if (!isFinite(lat) || !isFinite(lng)) return;
      const latLng: [number, number] = [lat, lng];
      setUserLatLng(latLng);

      if (!mapInstanceRef.current) return;
      const map = mapInstanceRef.current;
      const currentProfile = userProfileRef.current;
      const currentInitials = currentProfile.name && currentProfile.surname
        ? `${currentProfile.name[0]}${currentProfile.surname[0]}`.toUpperCase()
        : 'OM';

      const avatarHtml = currentProfile.selfieUrl
        ? `<img src="${String(currentProfile.selfieUrl).replace(/"/g, '&quot;')}" style="position: relative; z-index: 2; width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 2px solid #ffffff; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.3); flex-shrink: 0; display: block;" />`
        : `<div style="position: relative; z-index: 2; width: 36px; height: 36px; background-color: #2563eb; color: white; border: 2px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 13px; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.3); flex-shrink: 0;">${currentInitials}</div>`;

      const userBadgeHtml = userVerifiedRef.current ? buildGreenVerifiedBadgeHtml(15, 1) : '';
      const customIcon = L.divIcon({
        className: 'custom-user-location-marker',
        html: `
          <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;">
            <div style="position: absolute; width: 48px; height: 48px; background-color: #3b82f6; border-radius: 50%; opacity: 0.3; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            ${avatarHtml}
            ${userBadgeHtml}
          </div>
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 24],
      });

      if (markerRef.current) {
        markerRef.current.setIcon(customIcon);
        markerRef.current.setLatLng(latLng);
        if (!navigationActiveRef.current && !map.hasLayer(markerRef.current)) {
          try { markerRef.current.addTo(map); } catch {}
        }
      } else {
        const marker = L.marker(latLng, { icon: customIcon });
        marker.bindPopup(`<b>Your Location (${currentProfile.name} ${currentProfile.surname})</b>`);
        if (!navigationActiveRef.current) {
          marker.addTo(map);
        }
        markerRef.current = marker;
      }

      const validAccuracy = isFinite(accuracy) && accuracy > 0 ? accuracy : 25;
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setLatLng(latLng);
        accuracyCircleRef.current.setRadius(validAccuracy);
        if (!navigationActiveRef.current && !map.hasLayer(accuracyCircleRef.current)) {
          try { accuracyCircleRef.current.addTo(map); } catch {}
        }
      } else {
        const circle = L.circle(latLng, {
          radius: validAccuracy,
          color: '#3b82f6',
          fillColor: '#3b82f6',
          fillOpacity: 0.15,
          weight: 1,
        });
        if (!navigationActiveRef.current) {
          circle.addTo(map);
        }
        accuracyCircleRef.current = circle;
      }

      if (panTo && activeTabRef.current === 'gigs') {
        try {
          const size = map.getSize();
          if (size && size.x > 50 && size.y > 50) {
            map.flyTo(latLng, 16, { animate: true, duration: 1.5 });
          } else {
            map.setView(latLng, 16);
          }
        } catch {
          try {
            map.setView(latLng, 16);
          } catch {}
        }
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (isFinite(lat) && isFinite(lng)) {
          updateMapMarker(lat, lng, pos.coords.accuracy, true);
          const alreadyDone = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('osm_gps_reverse_done') === 'true';
          if (!hasReverseGeocodedGpsRef.current && !alreadyDone && localStorage.getItem('osm_currency_manual') !== 'true') {
            hasReverseGeocodedGpsRef.current = true;
            try { sessionStorage.setItem('osm_gps_reverse_done', 'true'); } catch {}
            fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`)
              .then(res => res.json())
              .then(data => {
                const cCode = data?.address?.country_code;
                const cName = data?.address?.country;
                if (cCode) {
                  applyDetectedCountry(cCode, cName, false);
                }
              })
              .catch(() => {});
          }
        }
      },
      (err) => {
        console.warn('Geolocation error:', err.message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (isFinite(lat) && isFinite(lng)) {
          updateMapMarker(lat, lng, pos.coords.accuracy, false);
        }
      },
      (err) => {
        console.warn('Watch position error:', err.message);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const handleMapSearchInputChange = async (val: string) => {
    setSearchQuery(val);
    if (val.length < 2) {
      setMapSearchSuggestions([]);
      return;
    }
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(val)}`);
      const data = await res.json();
      if (data && data.length > 0) {
        setMapSearchSuggestions(data.slice(0, 5));
      } else {
        setMapSearchSuggestions([]);
      }
    } catch (err) {
      console.error('Map search suggestion error:', err);
    }
  };

  const handleSelectMapSuggestion = (sugg: any) => {
    const { lat, lon, display_name } = sugg;
    const latVal = parseFloat(lat);
    const lonVal = parseFloat(lon);
    setSearchQuery(display_name);
    setMapSearchSuggestions([]);
    if (isFinite(latVal) && isFinite(lonVal)) {
      const latLng: [number, number] = [latVal, lonVal];
      if (searchAreaMarkerRef.current && mapInstanceRef.current) {
        try { mapInstanceRef.current.removeLayer(searchAreaMarkerRef.current); } catch {}
        searchAreaMarkerRef.current = null;
      }
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.flyTo(latLng, 14, { animate: true, duration: 1.3 });
        } catch {
          mapInstanceRef.current.setView(latLng, 14);
        }
        const searchMarker = L.marker(latLng).addTo(mapInstanceRef.current);
        searchMarker.bindPopup(`<b>${display_name}</b>`).openPopup();
        searchAreaMarkerRef.current = searchMarker;
      }
      setSearchOpen(false);
      const shortName = display_name.split(',')[0].trim() || display_name;
      setSearchedLocationPrompt({
        lat: latVal,
        lng: lonVal,
        shortName,
        fullName: display_name
      });
    }
  };

  // Search location via Nominatim (Free OpenStreetMap Geocoding API)
  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !mapInstanceRef.current) return;
    setMapSearchSuggestions([]);

    setIsSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();

      if (data && data.length > 0) {
        const { lat, lon, display_name } = data[0];
        const latVal = parseFloat(lat);
        const lonVal = parseFloat(lon);
        if (isFinite(latVal) && isFinite(lonVal)) {
          const latLng: [number, number] = [latVal, lonVal];

          if (searchAreaMarkerRef.current && mapInstanceRef.current) {
            try { mapInstanceRef.current.removeLayer(searchAreaMarkerRef.current); } catch {}
            searchAreaMarkerRef.current = null;
          }

          try {
            const size = mapInstanceRef.current.getSize();
            if (size && size.x > 50 && size.y > 50) {
              mapInstanceRef.current.flyTo(latLng, 14, { animate: true, duration: 1.3 });
            } else {
              mapInstanceRef.current.setView(latLng, 14);
            }
          } catch {
            mapInstanceRef.current.setView(latLng, 14);
          }

          const searchMarker = L.marker(latLng).addTo(mapInstanceRef.current);
          searchMarker.bindPopup(`<b>${display_name}</b>`).openPopup();
          searchAreaMarkerRef.current = searchMarker;
          setSearchOpen(false);

          const shortName = display_name.split(',')[0].trim() || searchQuery.trim();
          setSearchedLocationPrompt({
            lat: latVal,
            lng: lonVal,
            shortName,
            fullName: display_name
          });
        } else {
          alert('Location coordinates invalid.');
        }
      } else {
        alert('Location not found. Please try another search term.');
      }
    } catch (err) {
      console.error('Search error:', err);
      alert('Failed to search location. Please check your network.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSeekersSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seekersQuery.trim()) return;
    setIsSearchingSeekers(true);
    setTimeout(() => {
      setIsSearchingSeekers(false);
    }, 400);
  };

  const handleCreateService = (postType: 'service' | 'gig' = 'service') => {
    if (!userProfile.isVerified) {
      setActiveTab('profile');
      alert('Please complete sign-in and face selfie verification first.');
      return;
    }
    if (userProfile.isFrozen && !isMainAdmin) {
      alert(userProfile.frozenReason || `Your account is frozen after receiving 3 warnings. Please contact ${MAIN_ADMIN_DISPLAY_NAME}.`);
      return;
    }
    if (myReferralRecord?.status === 'frozen') {
      alert(`Your referral account is currently frozen${myReferralRecord.frozenReason ? `: ${myReferralRecord.frozenReason}` : '. Please contact your referrer.'}`);
      return;
    }
    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
      locationDebounceRef.current = null;
    }
    if (locationAbortRef.current) {
      locationAbortRef.current.abort();
      locationAbortRef.current = null;
    }
    setCreatePostType(postType);
    setEditingService(null);
    setTrade('Construction');
    setProviderName(userProfile.name && userProfile.surname ? `${userProfile.name} ${userProfile.surname}` : '');
    setServiceDescription('');
    setLocationInput(userProfile.location || '');
    setContactInfo(userProfile.contact || '');
    setGigBudget('');
    setGigScheduledPublishAt('');
    setLocationSuggestions([]);
    setIsLoadingLocationSuggestions(false);
    setLocationSearchPerformed(false);
    setLocationSuggestionsFailed(false);
    setLocationInputFocused(false);
    setSelectedGigCoords(null);
    setCreateModalOpen(true);
  };

  const handleOpenEditService = (service: ServiceItem) => {
    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
      locationDebounceRef.current = null;
    }
    if (locationAbortRef.current) {
      locationAbortRef.current.abort();
      locationAbortRef.current = null;
    }
    setCreatePostType(isGigPostItem(service) ? 'gig' : 'service');
    setEditingService(service);
    setTrade(service.trade || 'Construction');
    setProviderName(service.name || '');
    setServiceDescription(service.description || '');
    setLocationInput(service.location || '');
    setContactInfo(service.contact || '');
    setGigBudget(service.budget || '');
    setGigScheduledPublishAt(service.scheduledPublishAt || '');
    setLocationSuggestions([]);
    setIsLoadingLocationSuggestions(false);
    setLocationSearchPerformed(false);
    setLocationSuggestionsFailed(false);
    setLocationInputFocused(false);
    setSelectedGigCoords(isFinite(Number(service.lat)) && isFinite(Number(service.lng)) ? { lat: Number(service.lat), lng: Number(service.lng) } : null);
    setCreateModalOpen(true);
  };

  const normalizeGigLocationSuggestions = (items: any[]): any[] => {
    const seen = new Set<string>();
    const normalized: any[] = [];
    for (const item of items) {
      const display = String(item.display_name || '').trim();
      if (!display) continue;
      const key = display.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const parts = display.split(',').map((p: string) => p.trim()).filter(Boolean);
      const primary = String(item.primary || parts[0] || display);
      const secondary = String(item.secondary || parts.slice(1).join(', '));
      normalized.push({
        ...item,
        display_name: display,
        primary,
        secondary
      });
      if (normalized.length >= 6) break;
    }
    return normalized;
  };

  const fetchLocationSuggestionsMultiProvider = async (
    rawQuery: string,
    signal: AbortSignal
  ): Promise<{ results: any[]; failed: boolean }> => {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) return { results: [], failed: false };

    const hasBias = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1]);
    const biasLat = hasBias ? userLatLng[0] : null;
    const biasLon = hasBias ? userLatLng[1] : null;
    let anyProviderSucceeded = false;

    const tryProviders = async (qText: string): Promise<any[]> => {
      // 1. Server-side proxy (avoids browser CORS/referrer/User-Agent blocks)
      try {
        const biasParam = biasLat !== null && biasLon !== null
          ? `&lat=${encodeURIComponent(String(biasLat))}&lon=${encodeURIComponent(String(biasLon))}`
          : '';
        const proxyRes = await fetch(`/api/geocode/suggest?q=${encodeURIComponent(qText)}${biasParam}`, { signal });
        const contentType = proxyRes.headers.get('content-type') || '';
        if (proxyRes.ok && contentType.includes('application/json')) {
          const proxyData = await proxyRes.json();
          if (proxyData && Array.isArray(proxyData.results)) {
            if (!proxyData.failed) {
              anyProviderSucceeded = true;
            }
            const mapped = normalizeGigLocationSuggestions(proxyData.results);
            if (mapped.length > 0) return mapped;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
      }

      // 2. Photon (fast, CORS-friendly OpenStreetMap autocomplete)
      try {
        const biasParam = biasLat !== null && biasLon !== null ? `&lat=${biasLat}&lon=${biasLon}` : '';
        const photonRes = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(qText)}&limit=6${biasParam}`,
          { signal }
        );
        if (photonRes.ok) {
          anyProviderSucceeded = true;
          const photonData = await photonRes.json();
          if (Array.isArray(photonData?.features) && photonData.features.length > 0) {
            const mapped = normalizeGigLocationSuggestions(
              photonData.features.map((f: any) => {
                const p = f?.properties || {};
                const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
                const streetPart = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
                const primary = p.name || streetPart || p.city || p.district || p.state || '';
                const secondaryParts = [
                  p.name && streetPart ? streetPart : '',
                  p.district && p.district !== primary ? p.district : '',
                  p.city && p.city !== primary ? p.city : '',
                  p.state && p.state !== primary ? p.state : '',
                  p.postcode || '',
                  p.country && p.country !== primary ? p.country : ''
                ].filter(Boolean);
                const secondary = Array.from(new Set(secondaryParts)).join(', ');
                const display_name = [primary, secondary].filter(Boolean).join(', ');
                return {
                  display_name,
                  primary,
                  secondary,
                  lon: coords[0],
                  lat: coords[1],
                  address: {
                    country_code: p.countrycode ? String(p.countrycode).toLowerCase() : undefined,
                    country: p.country || undefined
                  }
                };
              })
            );
            if (mapped.length > 0) return mapped;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
      }

      // 3. ArcGIS World Geocoder (free, CORS-friendly, strong street/suburb/city coverage)
      try {
        const biasParam = biasLat !== null && biasLon !== null ? `&location=${encodeURIComponent(`${biasLon},${biasLat}`)}` : '';
        const arcRes = await fetch(
          `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(qText)}&f=json&outFields=PlaceName,City,Region,Country,LongLabel&maxLocations=6${biasParam}`,
          { signal }
        );
        if (arcRes.ok) {
          anyProviderSucceeded = true;
          const arcData = await arcRes.json();
          if (Array.isArray(arcData?.candidates) && arcData.candidates.length > 0) {
            const mapped = normalizeGigLocationSuggestions(
              arcData.candidates.map((c: any) => {
                const label = String(c?.attributes?.LongLabel || c?.address || '').trim();
                const parts = label.split(',').map((p: string) => p.trim()).filter(Boolean);
                const primary = String(c?.attributes?.PlaceName || parts[0] || label);
                const secondary = parts.slice(1).join(', ');
                return {
                  display_name: label,
                  primary,
                  secondary,
                  lat: c?.location?.y,
                  lon: c?.location?.x,
                  address: { country: c?.attributes?.Country || undefined }
                };
              })
            );
            if (mapped.length > 0) return mapped;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
      }

      // 4. Nominatim (OpenStreetMap)
      try {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&q=${encodeURIComponent(qText)}`,
          { signal }
        );
        if (nomRes.ok) {
          anyProviderSucceeded = true;
          const nomData = await nomRes.json();
          if (Array.isArray(nomData) && nomData.length > 0) {
            const mapped = normalizeGigLocationSuggestions(nomData);
            if (mapped.length > 0) return mapped;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
      }

      // 5. Open-Meteo Geocoding (free, fast, reliable global city/town fallback)
      try {
        const meteoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(qText)}&count=6&language=en&format=json`,
          { signal }
        );
        if (meteoRes.ok) {
          anyProviderSucceeded = true;
          const meteoData = await meteoRes.json();
          if (Array.isArray(meteoData?.results) && meteoData.results.length > 0) {
            const mapped = normalizeGigLocationSuggestions(
              meteoData.results.map((item: any) => {
                const primary = String(item.name || '').trim();
                const secondary = Array.from(
                  new Set([item.admin2, item.admin1, item.country].map((v: any) => String(v || '').trim()).filter((v: string) => v && v !== primary))
                ).join(', ');
                return {
                  display_name: [primary, secondary].filter(Boolean).join(', '),
                  primary,
                  secondary,
                  lat: item.latitude,
                  lon: item.longitude,
                  address: {
                    country_code: item.country_code ? String(item.country_code).toLowerCase() : undefined,
                    country: item.country || undefined
                  }
                };
              })
            );
            if (mapped.length > 0) return mapped;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
      }

      return [];
    };

    let results = await tryProviders(trimmed);
    if (results.length === 0 && !signal.aborted && trimmed.includes(',')) {
      const firstPart = trimmed.split(',')[0].trim();
      if (firstPart.length >= 2) {
        results = await tryProviders(firstPart);
      }
    }

    return {
      results,
      failed: !anyProviderSucceeded && results.length === 0
    };
  };

  const handleLocationInputChange = (val: string, preserveCoords = false) => {
    setLocationInput(val);
    if (!preserveCoords) {
      setSelectedGigCoords(null);
    }
    setLocationInputFocused(true);

    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
      locationDebounceRef.current = null;
    }
    if (locationAbortRef.current) {
      locationAbortRef.current.abort();
      locationAbortRef.current = null;
    }

    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setLocationSuggestions([]);
      setIsLoadingLocationSuggestions(false);
      setLocationSearchPerformed(false);
      setLocationSuggestionsFailed(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = locationSuggestionsCacheRef.current[cacheKey];
    if (cached && cached.length > 0) {
      setLocationSuggestions(cached);
      setIsLoadingLocationSuggestions(false);
      setLocationSearchPerformed(true);
      setLocationSuggestionsFailed(false);
      return;
    }

    setIsLoadingLocationSuggestions(true);
    setLocationSearchPerformed(false);
    setLocationSuggestionsFailed(false);

    locationDebounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      locationAbortRef.current = controller;
      try {
        const { results, failed } = await fetchLocationSuggestionsMultiProvider(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        if (results.length > 0) {
          locationSuggestionsCacheRef.current[cacheKey] = results;
        }
        setLocationSuggestions(results);
        setLocationSuggestionsFailed(failed);
        setLocationSearchPerformed(true);
        setIsLoadingLocationSuggestions(false);
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setLocationSuggestions([]);
        setLocationSuggestionsFailed(true);
        setLocationSearchPerformed(true);
        setIsLoadingLocationSuggestions(false);
      }
    }, 260);
  };

  const handleAutoDetectGigLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
      locationDebounceRef.current = null;
    }
    if (locationAbortRef.current) {
      locationAbortRef.current.abort();
      locationAbortRef.current = null;
    }
    setIsAutoDetectingGigLoc(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setSelectedGigCoords({ lat: latitude, lng: longitude });
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&addressdetails=1`);
          const data = await res.json();
          if (data && data.display_name) {
            setLocationInput(data.display_name);
          } else {
            setLocationInput(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
          }
          setLocationSuggestions([]);
          setLocationSearchPerformed(false);
          setLocationSuggestionsFailed(false);
          setIsLoadingLocationSuggestions(false);
        } catch {
          setLocationInput(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
        } finally {
          setIsAutoDetectingGigLoc(false);
        }
      },
      () => {
        alert('Unable to retrieve your current location.');
        setIsAutoDetectingGigLoc(false);
      },
      { enableHighAccuracy: true }
    );
  };

  const handleProfileLocationInputChange = async (val: string) => {
    setProfileForm(prev => ({ ...prev, location: val }));
    if (val.trim().length < 2) {
      setProfileLocationSuggestions([]);
      return;
    }
    try {
      const controller = new AbortController();
      const { results } = await fetchLocationSuggestionsMultiProvider(val, controller.signal);
      setProfileLocationSuggestions(results.slice(0, 5));
    } catch (err) {
      console.error('Suggestion error:', err);
    }
  };

  // Auto-set location automatically in profile feature via GPS & Reverse Geocoding
  const handleAutoDetectLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    setIsAutoDetecting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&addressdetails=1`);
          const data = await res.json();
          if (data?.address?.country_code && localStorage.getItem('osm_currency_manual') !== 'true') {
            applyDetectedCountry(data.address.country_code, data.address.country, false);
          }
          if (data && data.display_name) {
            setProfileForm(prev => ({
              ...prev,
              location: data.display_name,
              ...(data?.address?.country_code ? { countryCode: String(data.address.country_code).toUpperCase(), countryName: data.address.country || '' } : {})
            }));
          } else {
            setProfileForm(prev => ({ ...prev, location: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` }));
          }
        } catch (err) {
          console.error('Reverse geocode error:', err);
          setProfileForm(prev => ({ ...prev, location: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` }));
        } finally {
          setIsAutoDetecting(false);
        }
      },
      (err) => {
        console.error(err);
        alert('Unable to retrieve your location.');
        setIsAutoDetecting(false);
      },
      { enableHighAccuracy: true }
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.name.trim() || !profileForm.surname.trim() || !profileForm.location.trim()) {
      alert('Please fill in name, surname, and choose a location.');
      return;
    }

    const guessedCode = profileForm.countryCode || extractCountryCodeFromLocationText(profileForm.location);
    const resolvedCurrency = guessedCode ? getCurrencyForCountryCode(guessedCode, profileForm.countryName) : activeCurrency;
    const lockedProfile: UserProfile = {
      ...profileForm,
      countryCode: resolvedCurrency.countryCode,
      countryName: resolvedCurrency.countryName,
      currencyCode: resolvedCurrency.code,
      isLocked: true
    };
    setUserProfile(lockedProfile);
    if (guessedCode && localStorage.getItem('osm_currency_manual') !== 'true') {
      applyDetectedCountry(resolvedCurrency.countryCode, resolvedCurrency.countryName, false);
    }
    if (auth.currentUser) {
      await setDoc(doc(db, 'users', auth.currentUser.uid), lockedProfile, { merge: true });
      // Also keep any existing referral submission updated with full name, location, and contact
      if (myReferralRecord) {
        try {
          await updateDoc(doc(db, 'referrals', auth.currentUser.uid), {
            referredName: `${lockedProfile.name} ${lockedProfile.surname}`.trim().slice(0, 128),
            referredLocation: lockedProfile.location.trim().slice(0, 256),
            referredContact: lockedProfile.contact.trim().slice(0, 64)
          });
        } catch (err) {
          console.warn('Could not sync profile details to referral doc:', err);
        }
      }
    }
    setSuccessMessage('Your profile has been successfully saved and locked!');
    setSuccessModalOpen(true);
  };

  const handleCreateServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerName.trim() || !serviceDescription.trim() || !locationInput.trim() || !contactInfo.trim()) {
      alert('Please fill in all required fields, including a service description.');
      return;
    }

    setIsCreating(true);

    let lat = selectedGigCoords
      ? selectedGigCoords.lat
      : (editingService ? editingService.lat : (userLatLng ? userLatLng[0] : defaultCenter[0]));
    let lng = selectedGigCoords
      ? selectedGigCoords.lng
      : (editingService ? editingService.lng : (userLatLng ? userLatLng[1] : defaultCenter[1]));

    const shouldGeocode = !selectedGigCoords && (!editingService || locationInput.trim() !== editingService.location);
    if (shouldGeocode) {
      const geoController = new AbortController();
      const geoTimer = setTimeout(() => geoController.abort(), 5000);
      try {
        const { results } = await fetchLocationSuggestionsMultiProvider(locationInput.trim(), geoController.signal);
        if (results && results.length > 0) {
          const parsedLat = parseFloat(results[0].lat);
          const parsedLng = parseFloat(results[0].lon);
          if (isFinite(parsedLat) && isFinite(parsedLng)) {
            lat = parsedLat;
            lng = parsedLng;
          }
        }
      } catch (err) {
        console.warn('Multi-provider geocoding fallback error:', err);
      } finally {
        clearTimeout(geoTimer);
      }
    }

    if (editingService) {
      try {
        const updatedFields = {
          postType: createPostType,
          trade,
          name: providerName.trim(),
          description: serviceDescription.trim(),
          location: locationInput.trim(),
          contact: contactInfo.trim(),
          budget: createPostType === 'gig' ? gigBudget.trim() : '',
          scheduledPublishAt: createPostType === 'gig' ? (gigScheduledPublishAt || '') : '',
          lat,
          lng
        };
        await updateDoc(doc(db, 'services', editingService.id), updatedFields);
        setServices(prev => prev.map(s => s.id === editingService.id ? { ...s, ...updatedFields } : s));
        setNowTickMs(Date.now());
        setSuccessMessage(createPostType === 'gig' ? 'Your GiG post has been updated!' : 'Your service has been updated!');
      } catch (err) {
        console.warn('Update service error:', err);
        alert('Could not update this listing. Please make sure you are signed in as its owner.');
        setIsCreating(false);
        return;
      }
    } else {
      const isGig = createPostType === 'gig';
      const nowMs = Date.now();
      const scheduledMs = isGig && gigScheduledPublishAt ? new Date(gigScheduledPublishAt).getTime() : NaN;
      const isScheduledFuture = isGig && isFinite(scheduledMs) && scheduledMs > nowMs + 60 * 1000;
      const safeLogo = userProfile.selfieUrl && userProfile.selfieUrl.length < 400000 ? userProfile.selfieUrl : '';
      const newService: Record<string, any> = {
        postType: createPostType,
        trade,
        name: providerName.trim(),
        description: serviceDescription.trim(),
        location: locationInput.trim(),
        contact: contactInfo.trim(),
        ...(isGig && gigBudget.trim() ? { budget: gigBudget.trim() } : {}),
        ...(isGig && isScheduledFuture ? { scheduledPublishAt: gigScheduledPublishAt } : {}),
        lat,
        lng,
        isOnline: !isScheduledFuture,
        manuallyOffline: false,
        rating: '5.0',
        ratingCount: 0,
        ratingTotal: 0,
        completedGigs: 0,
        ...(safeLogo ? { providerLogo: safeLogo } : {}),
        providerVerified: isUserProfileVerifiedBadge,
        userId: auth.currentUser ? auth.currentUser.uid : 'anonymous',
        createdAt: new Date(nowMs).toISOString()
      };
      try {
        const docRef = await addDoc(collection(db, 'services'), newService);
        const createdItem: ServiceItem = {
          id: docRef.id,
          ...(newService as Omit<ServiceItem, 'id'>),
          lat,
          lng
        };
        setServices(prev => (prev.some(s => s.id === docRef.id) ? prev : [createdItem, ...prev]));
        setNowTickMs(nowMs);
        if (isGig) {
          setNearbyGigsSearchQuery('');
          setGigsShowAll(true);
          if (isScheduledFuture) {
            setSuccessMessage(`Your GiG post has been scheduled to automatically go live in Available Nearby GiGs at ${new Date(scheduledMs).toLocaleString()}!`);
          } else {
            setSuccessMessage('Your GiG post is now live in Available Nearby GiGs and pinned to the map so users can view and apply!');
            setNearbyGigsDrawerOpen(true);
          }
          setActiveTab('gigs');
          if (mapInstanceRef.current && isFinite(lat) && isFinite(lng)) {
            setTimeout(() => {
              try {
                mapInstanceRef.current?.flyTo([lat, lng], 16, { animate: true, duration: 1 });
              } catch {}
            }, 400);
          }
        } else {
          setSuccessMessage('Your service is now live in Seekers for users to hire!');
        }
      } catch (err) {
        console.error('Create listing error:', err);
        alert('Could not publish your listing right now. Please check your connection and try again.');
        setIsCreating(false);
        return;
      }
    }

    setIsCreating(false);
    setCreateModalOpen(false);
    setEditingService(null);

    setProviderName('');
    setServiceDescription('');
    setLocationInput('');
    setContactInfo('');
    setGigBudget('');
    setGigScheduledPublishAt('');
    setLocationSuggestions([]);
    setIsLoadingLocationSuggestions(false);
    setLocationSearchPerformed(false);
    setLocationSuggestionsFailed(false);
    setLocationInputFocused(false);
    setSelectedGigCoords(null);

    setSuccessModalOpen(true);
  };

  const handleConfirmDeleteService = async () => {
    if (!serviceToDelete) return;
    setIsDeletingService(true);
    try {
      await deleteDoc(doc(db, 'services', serviceToDelete.id));
      if (selectedServiceProfile?.id === serviceToDelete.id) {
        setSelectedServiceProfile(null);
      }
      setServiceToDelete(null);
      setSuccessMessage('Your service has been permanently deleted from the map and Seekers.');
      setSuccessModalOpen(true);
    } catch (err) {
      console.warn('Delete service error:', err);
      alert('Unable to delete this service. Only the creator can delete it.');
    } finally {
      setIsDeletingService(false);
    }
  };

  const handleToggleServiceOnline = async (service: ServiceItem) => {
    const activeUid = currentUid || auth.currentUser?.uid;
    if (!activeUid || service.userId !== activeUid) return;
    if (userProfile.isFrozen && !isMainAdmin) {
      alert(userProfile.frozenReason || `Your account is frozen after 3 warnings. Services cannot go online until reviewed by ${MAIN_ADMIN_DISPLAY_NAME}.`);
      return;
    }
    const isCurrentlyOnline = service.isOnline !== false;
    const nextOnline = !isCurrentlyOnline;
    try {
      await updateDoc(doc(db, 'services', service.id), {
        isOnline: nextOnline,
        manuallyOffline: !nextOnline
      });
    } catch (err) {
      console.warn('Toggle service status error:', err);
    }
  };

  const handleSignOut = async () => {
    try {
      const uid = auth.currentUser?.uid || currentUid;
      const signedOutInviteUrl = uid && typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?ref=${uid}`
        : '';

      if (uid) {
        try {
          const userServicesSnap = await getDocs(
            query(collection(db, 'services'), where('userId', '==', uid))
          );
          const offlinePromises: Promise<void>[] = [];
          userServicesSnap.forEach((svcDoc) => {
            const svcItem = { id: svcDoc.id, ...svcDoc.data() } as ServiceItem;
            // Keep GiG posts open after logout so other users can continue to view and apply to them
            if (isGigPostItem(svcItem)) return;
            offlinePromises.push(updateDoc(doc(db, 'services', svcDoc.id), { isOnline: false }));
          });
          if (offlinePromises.length > 0) {
            await Promise.all(offlinePromises);
          }
        } catch (err) {
          console.warn('Error setting services offline on logout:', err);
        }
      }

      clearNavigationFromMap();
      setIncomingHireRequest(null);
      setActiveHireRequest(null);
      setNavigationActive(false);
      setWaitingForAccept(false);

      await signOutUser(auth);
      hasAutoRoutedRegisteredRef.current = false;
      isVerifiedSessionRef.current = false;
      welcomeBackShownForSessionRef.current = false;
      setWelcomeBackModalOpen(false);
      setAppliedGigIds([]);
      setIncomingGigApplications([]);
      setUserProfile({
        email: '',
        name: '',
        surname: '',
        location: '',
        contact: '',
        selfieUrl: null,
        idDocumentUploaded: false,
        isVerified: false,
        isLocked: false
      });
      setTempSelfie(null);
      setIdFileName('');
      setUploadedIdDocs([]);
      setSelectedReferralReview(null);
      setFocusedAttachment(null);
      setSettingsModalOpen(false);
      setSettingsSubView('grid');
      setBankTransferDetails({ ...EMPTY_BANK_DETAILS });
      setBankForm({ ...EMPTY_BANK_DETAILS });
      setReferrerBankDetails(null);
      setBankSavedFeedback(false);
      setRegistrationGateNotice('');
      setAuthMode('signin');
      setAuthStep('signin');
      setActiveTab('profile');
      setLogoutShareUrl(signedOutInviteUrl);
      setLogoutShareStep('ask');
      setLogoutShareCopied(false);
      setLogoutSharePopupOpen(true);
    } catch (err) {
      console.warn('Sign out error:', err);
    }
  };

  const handleApplyToGig = async (gig: ServiceItem) => {
    const activeUserId = currentUid || auth.currentUser?.uid;
    if (!activeUserId || !userProfile.isVerified) {
      setActiveTab('profile');
      alert('Please sign in and verify your profile with a face selfie first before applying to GiGs.');
      return;
    }
    if (gig.userId && gig.userId === activeUserId) {
      alert('You cannot apply to your own GiG post.');
      return;
    }
    if (gig.manuallyOffline === true || !isGigScheduleDue(gig, Date.now())) {
      alert('This GiG post is currently closed or unavailable.');
      return;
    }
    if (userProfile.isFrozen && !isMainAdmin) {
      setActiveTab('profile');
      alert(userProfile.frozenReason || `Your account is frozen after receiving 3 warnings. Contact ${MAIN_ADMIN_DISPLAY_NAME} to review.`);
      return;
    }
    if (appliedGigIds.includes(gig.id)) {
      alert('You have already applied to this GiG post.');
      return;
    }
    setApplyingGigId(gig.id);
    setHiredService(gig);
    setWaitingForAccept(true);
    const clientLocation: [number, number] = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])
      ? userLatLng
      : defaultCenter;
    const nowIso = new Date().toISOString();
    const applicantName = `${userProfile.name} ${userProfile.surname}`.trim() || 'Seeker';
    const gigDestination = gig.location || 'GiG Location';
    try {
      const appDoc = await addDoc(collection(db, 'hireRequests'), {
        requestKind: 'gig_application',
        serviceId: gig.id,
        serviceName: gig.name,
        serviceTrade: gig.trade,
        serviceProviderId: gig.userId || 'provider-generic',
        serviceProviderLogo: gig.providerLogo || '',
        clientId: activeUserId,
        clientName: applicantName,
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || '',
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: gigDestination,
        serviceLat: gig.lat,
        serviceLng: gig.lng,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      });
      const requestObj: HireRequest = {
        id: appDoc.id,
        requestKind: 'gig_application',
        serviceId: gig.id,
        serviceName: gig.name,
        serviceTrade: gig.trade,
        serviceProviderId: gig.userId || 'provider-generic',
        serviceProviderLogo: gig.providerLogo,
        clientId: activeUserId,
        clientName: applicantName,
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || undefined,
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: gigDestination,
        serviceLat: gig.lat,
        serviceLng: gig.lng,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      setAppliedGigIds(prev => (prev.includes(gig.id) ? prev : [...prev, gig.id]));
      setActiveHireRequest(requestObj);
    } catch (err) {
      console.warn('Error applying to gig:', err);
      setWaitingForAccept(false);
      setHiredService(null);
      alert('Could not submit your application right now. Please try again.');
    } finally {
      setApplyingGigId(null);
    }
  };

  const handleHireService = async (service: ServiceItem) => {
    if (isGigPostItem(service)) {
      await handleApplyToGig(service);
      return;
    }
    const activeUserId = currentUid || auth.currentUser?.uid;
    if (service.userId && service.userId === activeUserId) {
      alert('You cannot hire your own service.');
      return;
    }
    if (service.isOnline === false) {
      alert('This service is currently offline and unavailable for hire.');
      return;
    }
    if (userProfile.isFrozen && !isMainAdmin) {
      setActiveTab('profile');
      alert(userProfile.frozenReason || `Your account is frozen after receiving 3 warnings. Contact ${MAIN_ADMIN_DISPLAY_NAME} to review.`);
      return;
    }
    if (!userProfile.isVerified) {
      setActiveTab('profile');
      alert('Please sign in and verify your profile with a face selfie first before hiring services.');
      return;
    }

    setHiredService(service);
    setWaitingForAccept(true);

    const clientLocation: [number, number] = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])
      ? userLatLng
      : defaultCenter;

    const userDestination = userProfile.location || service.location || 'Client Destination';

    try {
      const hireDoc = await addDoc(collection(db, 'hireRequests'), {
        serviceId: service.id,
        serviceName: service.name,
        serviceTrade: service.trade,
        serviceProviderId: service.userId || 'provider-generic',
        serviceProviderLogo: service.providerLogo || '',
        clientId: auth.currentUser ? auth.currentUser.uid : 'client-user',
        clientName: `${userProfile.name} ${userProfile.surname}`.trim() || 'Client',
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || '',
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: userDestination,
        serviceLat: service.lat,
        serviceLng: service.lng,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      const requestObj: HireRequest = {
        id: hireDoc.id,
        serviceId: service.id,
        serviceName: service.name,
        serviceTrade: service.trade,
        serviceProviderId: service.userId || 'provider-generic',
        serviceProviderLogo: service.providerLogo,
        clientId: auth.currentUser ? auth.currentUser.uid : 'client-user',
        clientName: `${userProfile.name} ${userProfile.surname}`.trim() || 'Client',
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || undefined,
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: userDestination,
        serviceLat: service.lat,
        serviceLng: service.lng,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      setActiveHireRequest(requestObj);
    } catch (err) {
      console.warn('Error creating hire request in database:', err);
      // Fallback for offline / instant usage
      const fallbackRequest: HireRequest = {
        id: 'local-' + Date.now(),
        serviceId: service.id,
        serviceName: service.name,
        serviceTrade: service.trade,
        serviceProviderId: service.userId || 'provider-generic',
        serviceProviderLogo: service.providerLogo,
        clientId: auth.currentUser ? auth.currentUser.uid : 'client-user',
        clientName: `${userProfile.name} ${userProfile.surname}`.trim() || 'Client',
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || undefined,
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: userDestination,
        serviceLat: service.lat,
        serviceLng: service.lng,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      setActiveHireRequest(fallbackRequest);
    }
  };

  const handleServiceAcceptRequest = async (requestToAccept?: HireRequest) => {
    const target = requestToAccept || activeHireRequest;
    if (!target) return;

    try {
      await updateDoc(doc(db, 'hireRequests', target.id), {
        status: 'accepted',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error updating request status:', err);
    }

    const updated = { ...target, status: 'accepted' as const };
    setWaitingForAccept(false);
    setActiveHireRequest(updated);
    setIncomingHireRequest(null);
    setPendingSeekerHireRequests(prev => prev.filter(r => r.id !== target.id));
    setIncomingGigApplications(prev => prev.map(a => (a.id === target.id ? { ...a, status: 'accepted' } : a)));
    setNavigationActive(true);
    setActiveTab('gigs');
  };

  const handleDeclineRequest = async (requestToDecline: HireRequest) => {
    try {
      await updateDoc(doc(db, 'hireRequests', requestToDecline.id), {
        status: 'declined',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error declining request:', err);
    }
    setIncomingHireRequest(null);
    setPendingSeekerHireRequests(prev => prev.filter(r => r.id !== requestToDecline.id));
    setIncomingGigApplications(prev => prev.filter(a => a.id !== requestToDecline.id));
  };

  const handleOpenCancelModal = () => {
    if (hasArrived) {
      alert('You cannot cancel this GiG after arriving at the location.');
      return;
    }
    const isClient = activeHireRequest?.clientId === auth.currentUser?.uid;
    setSelectedCancelReason(isClient ? CLIENT_CANCEL_SUGGESTIONS[0] : SERVICE_CANCEL_SUGGESTIONS[0]);
    setCustomCancelReason('');
    setCancelModalOpen(true);
  };

  const handleConfirmCancelNavigation = async () => {
    if (!activeHireRequest) {
      setCancelModalOpen(false);
      return;
    }
    if (hasArrived) {
      setCancelModalOpen(false);
      alert('You cannot cancel this GiG after arriving at the location.');
      return;
    }

    const finalReason = customCancelReason.trim() || selectedCancelReason || 'No reason specified';
    const isClient = activeHireRequest.clientId === auth.currentUser?.uid;

    try {
      await updateDoc(doc(db, 'hireRequests', activeHireRequest.id), {
        status: 'cancelled',
        cancelReason: finalReason,
        cancelledBy: isClient ? 'user' : 'service',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error cancelling navigation in database:', err);
    }

    setWaitingForAccept(false);
    setNavigationActive(false);
    clearNavigationFromMap();
    setCancelModalOpen(false);

    setCancellationAlert({
      cancelledBy: 'You',
      reason: finalReason
    });
    setActiveHireRequest(null);
  };

  const handleCompleteGigAndRate = async () => {
    if (!activeHireRequest) return;

    const ratingVal = selectedRating;
    const commentVal = ratingFeedback.trim();
    const serviceId = activeHireRequest.serviceId;
    const isSelfDemo = activeHireRequest.serviceProviderId === (currentUid || auth.currentUser?.uid);

    // 1. Update hire request
    try {
      await updateDoc(doc(db, 'hireRequests', activeHireRequest.id), {
        status: 'completed',
        rating: ratingVal,
        ratingComment: commentVal,
        serviceNotified: isSelfDemo ? true : false,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error completing hire request in database:', err);
    }

    // 2. Update service rating in services collection so all users see it in Seekers
    const targetService = services.find(s => s.id === serviceId);
    let newAvgRating = ratingVal.toFixed(1);
    if (targetService) {
      const hasExistingRatings = (targetService.ratingCount || 0) > 0;
      const currentCount = hasExistingRatings ? (targetService.ratingCount || 0) : 0;
      const currentTotal = hasExistingRatings ? (targetService.ratingTotal || 0) : 0;
      const newCount = currentCount + 1;
      const newTotal = currentTotal + ratingVal;
      newAvgRating = (newTotal / newCount).toFixed(1);

      try {
        await updateDoc(doc(db, 'services', serviceId), {
          rating: newAvgRating,
          ratingCount: newCount,
          ratingTotal: newTotal,
          completedGigs: (targetService.completedGigs || 0) + 1,
          lastRating: ratingVal,
          lastReview: commentVal
        });
      } catch (err) {
        console.warn('Error updating service rating in database:', err);
      }
    }

    // 3. Clear navigation and rating modal immediately upon service completion
    setWaitingForAccept(false);
    setIncomingHireRequest(null);
    setNavigationActive(false);
    setRatingModalOpen(false);
    clearNavigationFromMap();

    // 4. Pop-up animation thanking user for using service and rating service
    setThankUserData({
      serviceName: activeHireRequest.serviceName,
      rating: ratingVal
    });
    setThankUserModalOpen(true);

    // 5. Store service congratulation data (shown via real-time listener to service provider, or after user closes thank-you if testing same account)
    setServiceCongratData({
      requestId: activeHireRequest.id,
      rating: ratingVal,
      clientName: activeHireRequest.clientName,
      newRating: newAvgRating,
      comment: commentVal
    });

    setActiveHireRequest(null);
    setHiredService(null);
    setRatingFeedback('');
    setSelectedRating(5);
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  const handleCenterUser = () => {
    setSearchedAreaFilter(null);
    setSearchedLocationResultsOpen(false);
    setSearchedLocationPrompt(null);
    if (searchAreaMarkerRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(searchAreaMarkerRef.current); } catch {}
      searchAreaMarkerRef.current = null;
    }

    if (userLatLng && mapInstanceRef.current && isFinite(userLatLng[0]) && isFinite(userLatLng[1])) {
      try {
        const size = mapInstanceRef.current.getSize();
        if (size && size.x > 50 && size.y > 50) {
          mapInstanceRef.current.flyTo(userLatLng, 16, { animate: true, duration: 1.5 });
        } else {
          mapInstanceRef.current.setView(userLatLng, 16);
        }
      } catch {
        mapInstanceRef.current.setView(userLatLng, 16);
      }
      if (markerRef.current) {
        markerRef.current.openPopup();
      }
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (isFinite(lat) && isFinite(lng)) {
            const latLng: [number, number] = [lat, lng];
            setUserLatLng(latLng);
            if (mapInstanceRef.current) {
              try {
                const size = mapInstanceRef.current.getSize();
                if (size && size.x > 50 && size.y > 50) {
                  mapInstanceRef.current.flyTo(latLng, 16, { animate: true, duration: 1.5 });
                } else {
                  mapInstanceRef.current.setView(latLng, 16);
                }
              } catch {
                mapInstanceRef.current.setView(latLng, 16);
              }
            }
          }
        },
        () => {
          alert('Unable to retrieve your current location.');
        },
        { enableHighAccuracy: true }
      );
    }
  };

  const filteredServicesWithDistance = services
    .filter(s => s.isOnline !== false && !isGigPostItem(s))
    .map(s => {
      const sLat = Number(s.lat);
      const sLng = Number(s.lng);
      const distMiles =
        userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1]) && isFinite(sLat) && isFinite(sLng)
          ? calculateDistanceMiles(userLatLng[0], userLatLng[1], sLat, sLng)
          : null;
      return { service: s, distMiles };
    })
    .filter(({ service, distMiles }) => {
      if (distMiles !== null && distMiles > nearbyMilesRadius) return false;
      const q = seekersQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        service.name.toLowerCase().includes(q) ||
        service.trade.toLowerCase().includes(q) ||
        service.location.toLowerCase().includes(q) ||
        (service.description || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (a.distMiles !== null && b.distMiles !== null) return a.distMiles - b.distMiles;
      return 0;
    });

  const filteredServices = filteredServicesWithDistance.map(entry => entry.service);

  const allLiveGigEntries = useMemo(() => {
    const effectiveNowMs = Math.max(nowTickMs, Date.now());
    return services
      .filter(s => {
        if (!isGigPostItem(s)) return false;
        if (s.manuallyOffline === true) return false;
        return isGigScheduleDue(s, effectiveNowMs);
      })
      .map(s => {
        const sLat = Number(s.lat);
        const sLng = Number(s.lng);
        const distMiles =
          userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1]) && isFinite(sLat) && isFinite(sLng)
            ? calculateDistanceMiles(userLatLng[0], userLatLng[1], sLat, sLng)
            : null;
        return { service: s, distMiles };
      })
      .sort((a, b) => {
        const aTime = a.service.createdAt ? new Date(a.service.createdAt).getTime() : 0;
        const bTime = b.service.createdAt ? new Date(b.service.createdAt).getTime() : 0;
        if (a.distMiles !== null && b.distMiles !== null) {
          if (Math.abs(a.distMiles - b.distMiles) > 0.5) return a.distMiles - b.distMiles;
        }
        return bTime - aTime;
      });
  }, [services, userLatLng, nowTickMs]);

  const availableNearbyGigs = useMemo(() => {
    const activeUid = currentUid || auth.currentUser?.uid;
    const q = nearbyGigsSearchQuery.trim().toLowerCase();
    return allLiveGigEntries.filter(({ service, distMiles }) => {
      const isOwner = Boolean(service.userId && activeUid && service.userId === activeUid);
      if (!gigsShowAll && !isOwner && distMiles !== null && distMiles > nearbyMilesRadius) return false;
      if (!q) return true;
      return (
        service.name.toLowerCase().includes(q) ||
        service.trade.toLowerCase().includes(q) ||
        service.location.toLowerCase().includes(q) ||
        (service.description || '').toLowerCase().includes(q)
      );
    });
  }, [allLiveGigEntries, currentUid, gigsShowAll, nearbyMilesRadius, nearbyGigsSearchQuery]);

  const handleViewGigOnMap = (service: ServiceItem) => {
    playClickSound();
    setNearbyGigsDrawerOpen(false);
    const sLat = Number(service.lat);
    const sLng = Number(service.lng);
    if (mapInstanceRef.current && isFinite(sLat) && isFinite(sLng)) {
      try {
        mapInstanceRef.current.flyTo([sLat, sLng], 16, { animate: true, duration: 0.8 });
      } catch {}
    }
    setTimeout(() => {
      setSelectedServiceProfile(service);
    }, 450);
  };

  const visiblePostNotifications = notificationsEnabled
    ? postNotifications.filter(n =>
        !clearedNotifIds.includes(n.id) &&
        ((n.kind === 'service' && notifyServicesEnabled) ||
        (n.kind === 'market' && notifyItemsEnabled))
      )
    : [];
  const pendingMarketNotifCount = notificationsEnabled ? incomingMarketRequests.filter(r => r.status === 'pending').length : 0;
  const unreadPostNotifCount = visiblePostNotifications.filter(n => !readNotifIds.includes(n.id)).length;
  const hasNewNotificationMessages = notificationsEnabled && (unreadPostNotifCount > 0 || pendingMarketNotifCount > 0);
  const isBellGlowing = hasNewNotificationMessages;
  const isBellDancing = bellRinging || hasNewNotificationMessages;

  const searchedAreaServices = searchedAreaFilter
    ? services.filter(s =>
        s.isOnline !== false &&
        matchesSearchedArea(Number(s.lat), Number(s.lng), s.location, searchedAreaFilter)
      )
    : [];

  const searchedAreaMarketItems = searchedAreaFilter
    ? marketListings.filter(m =>
        m.type === 'market' &&
        matchesSearchedArea(Number(m.lat), Number(m.lng), m.location, searchedAreaFilter)
      )
    : [];

  const promptAvailableServicesCount = searchedLocationPrompt
    ? services.filter(s =>
        s.isOnline !== false &&
        matchesSearchedArea(Number(s.lat), Number(s.lng), s.location, searchedLocationPrompt)
      ).length
    : 0;

  const promptAvailableItemsCount = searchedLocationPrompt
    ? marketListings.filter(m =>
        m.type === 'market' &&
        matchesSearchedArea(Number(m.lat), Number(m.lng), m.location, searchedLocationPrompt)
      ).length
    : 0;

  const myServices = services.filter(s => s.userId && s.userId === (currentUid || auth.currentUser?.uid));

  const handleReferralsSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!referralsQuery.trim()) return;
    setIsSearchingReferrals(true);
    setTimeout(() => {
      setIsSearchingReferrals(false);
    }, 400);
  };

  const handleMarketSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!marketQuery.trim()) return;
    setIsSearchingMarket(true);
    setTimeout(() => {
      setIsSearchingMarket(false);
    }, 400);
  };

  const handleOpenCreateMarketListing = () => {
    if (!userProfile.isVerified) {
      setActiveTab('profile');
      alert('Please complete sign-in and face selfie verification first.');
      return;
    }
    if (userProfile.isFrozen && !isMainAdmin) {
      alert(userProfile.frozenReason || `Your account is frozen after receiving 3 warnings. Please contact ${MAIN_ADMIN_DISPLAY_NAME}.`);
      return;
    }
    if (myReferralRecord?.status === 'frozen') {
      alert(`Your referral account is currently frozen${myReferralRecord.frozenReason ? `: ${myReferralRecord.frozenReason}` : '. Please contact your referrer.'}`);
      return;
    }
    setEditingMarketListing(null);
    setMarketTitle('');
    setMarketCategory('Tools & Equipment');
    setMarketPriceOrReward('');
    setMarketDescription('');
    setMarketLocation(userProfile.location || '');
    setMarketContact(userProfile.contact || '');
    setMarketImages([]);
    setMarketLat(userLatLng && isFinite(userLatLng[0]) ? userLatLng[0] : null);
    setMarketLng(userLatLng && isFinite(userLatLng[1]) ? userLatLng[1] : null);
    setMarketLocationSuggestions([]);
    setIsLoadingMarketLocationSuggestions(false);
    setMarketLocationInputFocused(false);
    setMarketLocationSearchPerformed(false);
    setMarketModalOpen(true);
  };

  const handleOpenEditMarketListing = (listing: MarketListing) => {
    setEditingMarketListing(listing);
    setMarketTitle(listing.title);
    setMarketCategory(MARKET_ITEM_CATEGORIES.includes(listing.category) ? listing.category : MARKET_ITEM_CATEGORIES[0]);
    setMarketPriceOrReward(listing.priceOrReward || '');
    setMarketDescription(listing.description);
    setMarketLocation(listing.location);
    setMarketContact(listing.contact);
    setMarketImages(listing.images || []);
    setMarketLat(listing.lat !== undefined && isFinite(Number(listing.lat)) ? Number(listing.lat) : null);
    setMarketLng(listing.lng !== undefined && isFinite(Number(listing.lng)) ? Number(listing.lng) : null);
    setMarketLocationSuggestions([]);
    setIsLoadingMarketLocationSuggestions(false);
    setMarketLocationInputFocused(false);
    setMarketLocationSearchPerformed(false);
    setMarketModalOpen(true);
  };

  const handleMarketImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remaining = 4 - marketImages.length;
    if (remaining <= 0) {
      alert('You can upload up to 4 images per item listing.');
      return;
    }

    const updatedImages = [...marketImages];
    for (let i = 0; i < files.length && updatedImages.length < 4; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/')) continue;
      const rawDataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      });
      if (rawDataUrl) {
        let compressed = await compressImageDataUrl(rawDataUrl, 760, 0.7);
        if (compressed.length > 205000) {
          compressed = await compressImageDataUrl(rawDataUrl, 540, 0.56);
        }
        if (compressed.length <= 215000) {
          updatedImages.push(compressed);
        } else {
          alert(`Image "${file.name}" is still too large after compression. Please pick a smaller photo.`);
        }
      }
    }
    setMarketImages(updatedImages.slice(0, 4));
    e.target.value = '';
  };

  const handleRemoveMarketImage = (idx: number) => {
    setMarketImages(prev => prev.filter((_, i) => i !== idx));
  };

  const handleMarketLocationInputChange = (val: string, forceImmediate = false) => {
    setMarketLocation(val);
    setMarketLat(null);
    setMarketLng(null);

    if (marketLocationDebounceRef.current) {
      clearTimeout(marketLocationDebounceRef.current);
      marketLocationDebounceRef.current = null;
    }
    if (marketLocationAbortRef.current) {
      marketLocationAbortRef.current.abort();
      marketLocationAbortRef.current = null;
    }

    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setMarketLocationSuggestions([]);
      setIsLoadingMarketLocationSuggestions(false);
      setMarketLocationSearchPerformed(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = marketLocationCacheRef.current[cacheKey];
    if (cached && cached.length > 0) {
      setMarketLocationSuggestions(cached);
      setIsLoadingMarketLocationSuggestions(false);
      setMarketLocationSearchPerformed(true);
      return;
    }

    setIsLoadingMarketLocationSuggestions(true);
    setMarketLocationSearchPerformed(false);

    const executeFetch = async () => {
      const controller = new AbortController();
      marketLocationAbortRef.current = controller;
      try {
        const { results } = await fetchLocationSuggestionsMultiProvider(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        if (results.length > 0) {
          marketLocationCacheRef.current[cacheKey] = results;
        }
        setMarketLocationSuggestions(results.slice(0, 6));
        setMarketLocationSearchPerformed(true);
        setIsLoadingMarketLocationSuggestions(false);
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setMarketLocationSuggestions([]);
        setMarketLocationSearchPerformed(true);
        setIsLoadingMarketLocationSuggestions(false);
      }
    };

    if (forceImmediate) {
      executeFetch();
    } else {
      marketLocationDebounceRef.current = setTimeout(executeFetch, 240);
    }
  };

  const handleSelectMarketLocationSuggestion = (sugg: any) => {
    playClickSound();
    setMarketLocation(sugg.display_name);
    const pLat = parseFloat(sugg.lat);
    const pLng = parseFloat(sugg.lon);
    if (isFinite(pLat) && isFinite(pLng)) {
      setMarketLat(pLat);
      setMarketLng(pLng);
    }
    setMarketLocationSuggestions([]);
    setIsLoadingMarketLocationSuggestions(false);
    setMarketLocationSearchPerformed(false);
    setMarketLocationInputFocused(false);
  };

  const handleAutoDetectMarketLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    if (marketLocationDebounceRef.current) {
      clearTimeout(marketLocationDebounceRef.current);
      marketLocationDebounceRef.current = null;
    }
    if (marketLocationAbortRef.current) {
      marketLocationAbortRef.current.abort();
      marketLocationAbortRef.current = null;
    }
    setIsAutoDetectingMarketLoc(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        if (isFinite(latitude) && isFinite(longitude)) {
          setMarketLat(latitude);
          setMarketLng(longitude);
        }
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&addressdetails=1`);
          const data = await res.json();
          if (data?.address?.country_code && localStorage.getItem('osm_currency_manual') !== 'true') {
            applyDetectedCountry(data.address.country_code, data.address.country, false);
          }
          if (data && data.display_name) {
            setMarketLocation(data.display_name);
          } else {
            setMarketLocation(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
          }
          setMarketLocationSuggestions([]);
          setIsLoadingMarketLocationSuggestions(false);
          setMarketLocationSearchPerformed(false);
          setMarketLocationInputFocused(false);
        } catch {
          setMarketLocation(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
        } finally {
          setIsAutoDetectingMarketLoc(false);
        }
      },
      () => {
        alert('Unable to retrieve your current location.');
        setIsAutoDetectingMarketLoc(false);
      },
      { enableHighAccuracy: true }
    );
  };

  const handleViewListingOnMap = async (item: MarketListing) => {
    let targetLat = Number(item.lat);
    let targetLng = Number(item.lng);

    if (!isFinite(targetLat) || !isFinite(targetLng)) {
      if (item.location) {
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(item.location)}`);
          const data = await res.json();
          if (data && data.length > 0) {
            const pLat = parseFloat(data[0].lat);
            const pLng = parseFloat(data[0].lon);
            if (isFinite(pLat) && isFinite(pLng)) {
              targetLat = pLat;
              targetLng = pLng;
            }
          }
        } catch {
          // Fallback handled below
        }
      }
    }

    if (!isFinite(targetLat) || !isFinite(targetLng)) {
      const fallback = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1]) ? userLatLng : defaultCenter;
      targetLat = fallback[0];
      targetLng = fallback[1];
    }

    setSelectedMarketListing(null);
    setMarketCongratModalOpen(false);
    setMarketCongratData(null);
    setMapSlideIndex(0);
    setFocusedMapMarketItem(item);
    pendingMapFocusRef.current = [targetLat, targetLng];
    setActiveTab('gigs');

    setTimeout(() => {
      if (mapInstanceRef.current && isFinite(targetLat) && isFinite(targetLng)) {
        try {
          mapInstanceRef.current.invalidateSize();
          const size = mapInstanceRef.current.getSize();
          if (size && size.x > 50 && size.y > 50) {
            mapInstanceRef.current.flyTo([targetLat, targetLng], 16, { animate: true, duration: 1.1 });
          } else {
            mapInstanceRef.current.setView([targetLat, targetLng], 16);
          }
        } catch {
          try {
            mapInstanceRef.current.setView([targetLat, targetLng], 16);
          } catch {}
        }
      }
      const existingMarker = marketMarkersRef.current[item.id];
      if (existingMarker) {
        try {
          existingMarker.openTooltip();
        } catch {}
      }
    }, 260);
  };

  const handleOpenMarketActionModal = (item: MarketListing, mode: 'viewing' | 'buy') => {
    if (!auth.currentUser || !userProfile.isVerified) {
      setSelectedMarketListing(null);
      setActiveTab('profile');
      alert('Please complete sign-in and identity verification first to arrange viewing or buy items.');
      return;
    }
    if (myReferralRecord?.status === 'frozen') {
      alert(`Your referral account is currently frozen${myReferralRecord.frozenReason ? `: ${myReferralRecord.frozenReason}` : '. Please contact your referrer.'}`);
      return;
    }
    if (item.userId && item.userId === (currentUid || auth.currentUser.uid)) {
      alert('This is your own listing.');
      return;
    }
    if (!item.userId) {
      alert('Owner information is missing for this listing.');
      return;
    }
    setMarketReqPreferredTime(mode === 'viewing' ? 'Today / Flexible' : '');
    setMarketReqMessage('');
    setMarketRequestModal({ item, mode });
  };

  const handleSubmitMarketRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marketRequestModal || !auth.currentUser) return;
    const { item, mode } = marketRequestModal;
    if (!item.userId) return;

    setIsSendingMarketRequest(true);
    try {
      let safeBuyerSelfie = userProfile.selfieUrl || '';
      if (safeBuyerSelfie.length > 340000) {
        safeBuyerSelfie = await compressImageDataUrl(safeBuyerSelfie, 360, 0.7);
      }
      let safeListingImg = item.images && item.images.length > 0 ? item.images[0] : '';
      if (safeListingImg.length > 210000) {
        safeListingImg = await compressImageDataUrl(safeListingImg, 480, 0.72);
      }
      const nowIso = new Date().toISOString();
      const displayPrice = item.priceOrReward
        ? formatPriceWithCurrencySymbol(item.priceOrReward, activeCurrency, item.currencyCode)
        : '';

      const payload: Omit<MarketRequest, 'id'> = {
        listingId: item.id,
        listingTitle: item.title.slice(0, 128),
        ...(displayPrice ? { listingPrice: displayPrice.slice(0, 64) } : {}),
        ...(safeListingImg && safeListingImg.length <= 220000 ? { listingImage: safeListingImg } : {}),
        ...(item.location ? { listingLocation: item.location.slice(0, 256) } : {}),
        ownerId: item.userId,
        ...(item.providerName ? { ownerName: item.providerName.slice(0, 128) } : {}),
        buyerId: auth.currentUser.uid,
        buyerName: (`${userProfile.name} ${userProfile.surname}`.trim() || userProfile.email || 'Member').slice(0, 128),
        buyerEmail: (userProfile.email || auth.currentUser.email || 'user@app').slice(0, 128),
        ...(userProfile.contact ? { buyerContact: userProfile.contact.slice(0, 64) } : {}),
        ...(userProfile.location ? { buyerLocation: userProfile.location.slice(0, 256) } : {}),
        ...(safeBuyerSelfie && safeBuyerSelfie.length <= 350000 ? { buyerSelfieUrl: safeBuyerSelfie } : {}),
        buyerIsVerified: Boolean(userProfile.isVerified),
        requestType: mode,
        ...(mode === 'viewing' && marketReqPreferredTime.trim() ? { preferredTime: marketReqPreferredTime.trim().slice(0, 128) } : {}),
        ...(marketReqMessage.trim() ? { message: marketReqMessage.trim().slice(0, 500) } : {}),
        status: 'pending',
        buyerNotified: false,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await addDoc(collection(db, 'marketRequests'), payload);
      setMarketRequestModal(null);
      setSelectedMarketListing(null);
      setMarketReqMessage('');
      setMarketReqPreferredTime('');
      setSuccessMessage(
        mode === 'viewing'
          ? `Viewing request sent to ${item.providerName || 'the item owner'} for "${item.title}"!`
          : `Buy request sent to ${item.providerName || 'the item owner'} for "${item.title}"!`
      );
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.CREATE, 'marketRequests');
    } finally {
      setIsSendingMarketRequest(false);
    }
  };

  const handleOpenBuyerProfile = async (req: MarketRequest) => {
    setViewingBuyerProfile({
      buyerId: req.buyerId,
      name: req.buyerName || 'Member',
      email: req.buyerEmail,
      contact: req.buyerContact,
      location: req.buyerLocation,
      selfieUrl: req.buyerSelfieUrl || null,
      isVerified: req.buyerIsVerified
    });
    setIsLoadingBuyerProfile(true);
    try {
      const userSnap = await getDoc(doc(db, 'users', req.buyerId));
      if (userSnap.exists()) {
        const uData = userSnap.data() as UserProfile;
        setViewingBuyerProfile({
          buyerId: req.buyerId,
          name: uData.name || req.buyerName || 'Member',
          surname: uData.surname || '',
          email: uData.email || req.buyerEmail,
          contact: uData.contact || req.buyerContact,
          location: uData.location || req.buyerLocation,
          selfieUrl: uData.selfieUrl || req.buyerSelfieUrl || null,
          isVerified: uData.isVerified ?? req.buyerIsVerified,
          countryName: uData.countryName,
          currencyCode: uData.currencyCode
        });
      }
    } catch (err) {
      console.warn('Could not load buyer profile doc, using request snapshot:', err);
    } finally {
      setIsLoadingBuyerProfile(false);
    }
  };

  const handleOwnerRespondMarketRequest = async (req: MarketRequest, decision: 'accepted' | 'rejected') => {
    if (!auth.currentUser || req.ownerId !== auth.currentUser.uid) return;
    setIsRespondingMarketRequest(true);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'marketRequests', req.id), {
        status: decision,
        ownerReply: ownerPopupReplyInput.trim().slice(0, 500),
        updatedAt: nowIso
      });
      dismissedOwnerMarketPopupIdsRef.current.add(req.id);
      setOwnerPopupReplyInput('');
      setActiveOwnerMarketPopup(null);

      if (decision === 'accepted' && req.requestType === 'buy') {
        const listing = marketListings.find(m => m.id === req.listingId);
        const ownerLat = listing && isFinite(Number(listing.lat)) && Number(listing.lat) !== 0
          ? Number(listing.lat)
          : (userLatLng && isFinite(userLatLng[0]) ? userLatLng[0] : defaultCenter[0]);
        const ownerLng = listing && isFinite(Number(listing.lng)) && Number(listing.lng) !== 0
          ? Number(listing.lng)
          : (userLatLng && isFinite(userLatLng[1]) ? userLatLng[1] : defaultCenter[1]);
        const ownerDestination = listing?.location || req.listingLocation || userProfile.location || 'Item Owner Location';

        let buyerStartLat = ownerLat + 0.013;
        let buyerStartLng = ownerLng - 0.016;
        if (req.buyerLocation && req.buyerLocation.trim().length >= 3) {
          try {
            const ctrl = new AbortController();
            const tid = setTimeout(() => ctrl.abort(), 3500);
            const suggestions = await fetchLocationSuggestionsMultiProvider(req.buyerLocation.trim(), ctrl.signal);
            clearTimeout(tid);
            const firstMatch = suggestions?.results?.[0];
            if (firstMatch && isFinite(Number(firstMatch.lat)) && isFinite(Number(firstMatch.lon))) {
              buyerStartLat = Number(firstMatch.lat);
              buyerStartLng = Number(firstMatch.lon);
            }
          } catch {}
        }
        // Keep visible road route if buyer and item owner coordinates are identical
        if (Math.abs(buyerStartLat - ownerLat) < 0.001 && Math.abs(buyerStartLng - ownerLng) < 0.001) {
          buyerStartLat = ownerLat + 0.013;
          buyerStartLng = ownerLng - 0.016;
        }

        const ownerDisplayName = req.ownerName || `${userProfile.name} ${userProfile.surname}`.trim() || 'Item Owner';
        const navPayload = {
          requestKind: 'market_buy' as const,
          serviceId: req.listingId,
          serviceName: req.listingTitle,
          serviceTrade: 'Market Purchase',
          serviceProviderId: req.buyerId,
          serviceProviderLogo: req.listingImage || listing?.images?.[0] || '',
          clientId: req.ownerId,
          clientName: ownerDisplayName,
          clientEmail: userProfile.email || auth.currentUser.email || '',
          clientSelfieUrl: userProfile.selfieUrl || '',
          clientLat: ownerLat,
          clientLng: ownerLng,
          destination: ownerDestination,
          serviceLat: buyerStartLat,
          serviceLng: buyerStartLng,
          status: 'accepted' as const,
          createdAt: nowIso,
          updatedAt: nowIso
        };

        const navDoc = await addDoc(collection(db, 'hireRequests'), navPayload);
        const navRequest: HireRequest = {
          id: navDoc.id,
          ...navPayload
        };

        setMarketRequestsDrawerOpen(false);
        setSelectedMarketListing(null);
        setFocusedMapMarketItem(null);
        setNearbyGigsDrawerOpen(false);
        setSuccessModalOpen(false);
        setWaitingForAccept(false);
        setIncomingHireRequest(null);
        setActiveHireRequest(navRequest);
        setNavigationActive(true);
        setActiveTab('gigs');
        return;
      }

      setSuccessMessage(
        decision === 'accepted'
          ? `You accepted ${req.buyerName}'s ${req.requestType === 'viewing' ? 'viewing' : 'buy'} request for "${req.listingTitle}"!`
          : `You rejected ${req.buyerName}'s ${req.requestType === 'viewing' ? 'viewing' : 'buy'} request.`
      );
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `marketRequests/${req.id}`);
    } finally {
      setIsRespondingMarketRequest(false);
    }
  };

  const handleDismissBuyerMarketAlert = async (req: MarketRequest) => {
    ackedBuyerMarketAlertIdsRef.current.add(req.id);
    setActiveBuyerMarketAlert(null);
    try {
      await updateDoc(doc(db, 'marketRequests', req.id), {
        buyerNotified: true,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Failed to acknowledge market request notification:', err);
    }
  };

  const handleMarketListingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marketTitle.trim() || !marketDescription.trim() || !marketLocation.trim() || !marketContact.trim()) {
      alert('Please fill in all required listing fields.');
      return;
    }
    if (!auth.currentUser) {
      alert('Please sign in first.');
      return;
    }

    setIsSavingMarket(true);
    try {
      let resolvedLat = marketLat !== null && isFinite(marketLat)
        ? marketLat
        : (editingMarketListing?.lat !== undefined && isFinite(Number(editingMarketListing.lat)) ? Number(editingMarketListing.lat) : NaN);
      let resolvedLng = marketLng !== null && isFinite(marketLng)
        ? marketLng
        : (editingMarketListing?.lng !== undefined && isFinite(Number(editingMarketListing.lng)) ? Number(editingMarketListing.lng) : NaN);

      const locationChanged = !editingMarketListing || marketLocation.trim() !== editingMarketListing.location;
      if (!isFinite(resolvedLat) || !isFinite(resolvedLng) || (locationChanged && marketLat === null)) {
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(marketLocation.trim())}`);
          const data = await res.json();
          if (data && data.length > 0) {
            const parsedLat = parseFloat(data[0].lat);
            const parsedLng = parseFloat(data[0].lon);
            if (isFinite(parsedLat) && isFinite(parsedLng)) {
              resolvedLat = parsedLat;
              resolvedLng = parsedLng;
            }
          }
        } catch (geoErr) {
          console.warn('Market geocoding fallback:', geoErr);
        }
      }

      if (!isFinite(resolvedLat) || !isFinite(resolvedLng)) {
        const fallback = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1]) ? userLatLng : defaultCenter;
        resolvedLat = fallback[0];
        resolvedLng = fallback[1];
      }

      const formattedPriceForSave = normalizeSellingPriceForSave(marketPriceOrReward, activeCurrency);
      const ownerUid = auth.currentUser.uid;
      const storedImages = await Promise.all(
        marketImages.slice(0, 4).map(async (img, idx) =>
          uploadDocumentToStorage(ownerUid, 'market-images', img, `listing_${idx}.jpg`, 'image/jpeg')
        )
      );

      if (editingMarketListing) {
        await updateDoc(doc(db, 'marketListings', editingMarketListing.id), {
          type: 'market',
          title: marketTitle.trim(),
          category: marketCategory,
          description: marketDescription.trim(),
          priceOrReward: formattedPriceForSave,
          currencyCode: activeCurrency.code,
          currencySymbol: activeCurrency.symbol,
          location: marketLocation.trim(),
          contact: marketContact.trim(),
          images: storedImages,
          lat: resolvedLat,
          lng: resolvedLng,
          providerName: `${userProfile.name} ${userProfile.surname}`.trim() || editingMarketListing.providerName || userProfile.email || 'Member',
          providerLogo: userProfile.selfieUrl || editingMarketListing.providerLogo || '',
          providerVerified: isUserProfileVerifiedBadge
        });
        setMarketModalOpen(false);
        setEditingMarketListing(null);
        setSuccessMessage('Your market item has been updated!');
        setSuccessModalOpen(true);
      } else {
        const newListingPayload: Omit<MarketListing, 'id'> = {
          type: 'market',
          title: marketTitle.trim(),
          category: marketCategory,
          description: marketDescription.trim(),
          priceOrReward: formattedPriceForSave,
          currencyCode: activeCurrency.code,
          currencySymbol: activeCurrency.symbol,
          location: marketLocation.trim(),
          contact: marketContact.trim(),
          images: storedImages,
          lat: resolvedLat,
          lng: resolvedLng,
          providerName: `${userProfile.name} ${userProfile.surname}`.trim() || userProfile.email || 'Member',
          providerLogo: userProfile.selfieUrl || '',
          providerVerified: isUserProfileVerifiedBadge,
          userId: ownerUid,
          createdAt: new Date().toISOString()
        };
        const createdRef = await addDoc(collection(db, 'marketListings'), newListingPayload);
        setMarketModalOpen(false);
        setEditingMarketListing(null);
        setMarketCongratData({
          id: createdRef.id,
          ...newListingPayload
        });
        setMarketCongratModalOpen(true);
      }
    } catch (err) {
      console.warn('Save listing error:', err);
      alert('Could not save listing. Please check your inputs and image sizes, then try again.');
    } finally {
      setIsSavingMarket(false);
    }
  };

  const handleConfirmDeleteMarketListing = async () => {
    if (!marketListingToDelete) return;
    setIsDeletingMarketListing(true);
    try {
      await deleteDoc(doc(db, 'marketListings', marketListingToDelete.id));
      if (selectedMarketListing?.id === marketListingToDelete.id) {
        setSelectedMarketListing(null);
      }
      if (focusedMapMarketItem?.id === marketListingToDelete.id) {
        setFocusedMapMarketItem(null);
      }
      setMarketListingToDelete(null);
      setSuccessMessage('Listing deleted successfully.');
      setSuccessModalOpen(true);
    } catch (err) {
      console.warn('Delete listing error:', err);
      alert('Unable to delete this listing.');
    } finally {
      setIsDeletingMarketListing(false);
    }
  };

  const handleConfirmRemovePurchasedItem = async () => {
    if (!purchasedItemRemovalModal) return;
    setIsRemovingPurchasedItem(true);
    const { listingId, itemTitle } = purchasedItemRemovalModal;
    try {
      if (listingId) {
        await deleteDoc(doc(db, 'marketListings', listingId));
        setMarketListings(prev => prev.filter(m => m.id !== listingId));
      }
      if (selectedMarketListing?.id === listingId) {
        setSelectedMarketListing(null);
      }
      if (focusedMapMarketItem?.id === listingId) {
        setFocusedMapMarketItem(null);
      }
      setPurchasedItemRemovalModal(null);
      setSuccessMessage(`"${itemTitle}" has been removed from the map and app.`);
      setSuccessModalOpen(true);
    } catch (err) {
      console.warn('Delete purchased listing error:', err);
      alert('Unable to remove item from the map and app right now.');
    } finally {
      setIsRemovingPurchasedItem(false);
    }
  };

  const handleKeepPurchasedItem = () => {
    playClickSound();
    if (!purchasedItemRemovalModal) return;
    const { itemTitle } = purchasedItemRemovalModal;
    setPurchasedItemRemovalModal(null);
    setSuccessMessage(`"${itemTitle}" was marked purchased and kept on the map and app.`);
    setSuccessModalOpen(true);
  };

  const userReferralInviteUrl = currentUid && typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?ref=${currentUid}`
    : '';

  const handleCopyInviteLink = async () => {
    if (!userReferralInviteUrl) return;
    try {
      await navigator.clipboard.writeText(userReferralInviteUrl);
      setCopiedInviteLink(true);
      setTimeout(() => setCopiedInviteLink(false), 2500);
    } catch {
      const temp = document.createElement('input');
      temp.value = userReferralInviteUrl;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      setCopiedInviteLink(true);
      setTimeout(() => setCopiedInviteLink(false), 2500);
    }
  };

  const handleNativeShareInviteLink = async () => {
    if (!userReferralInviteUrl) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Join my network',
          text: 'Sign up and verify your profile using my exact referral link:',
          url: userReferralInviteUrl
        });
        return;
      } catch {
        // User cancelled or share unsupported, fallback to copy
      }
    }
    handleCopyInviteLink();
  };

  const handleCopyLogoutShareLink = async () => {
    if (!logoutShareUrl) return;
    try {
      await navigator.clipboard.writeText(logoutShareUrl);
      setLogoutShareCopied(true);
      setTimeout(() => setLogoutShareCopied(false), 2500);
    } catch {
      const temp = document.createElement('input');
      temp.value = logoutShareUrl;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      setLogoutShareCopied(true);
      setTimeout(() => setLogoutShareCopied(false), 2500);
    }
  };

  const handleNativeShareLogoutLink = async () => {
    if (!logoutShareUrl) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Join my network & earn monthly',
          text: 'Register and verify your profile using my referral link:',
          url: logoutShareUrl
        });
        return;
      } catch {
        // Fallback to copy if share is dismissed or unsupported
      }
    }
    handleCopyLogoutShareLink();
  };

  const handleApprovePaymentProof = async (referral: ReferralJoin) => {
    if (!auth.currentUser || (referral.referrerId !== auth.currentUser.uid && !isMainAdmin)) return;
    setIsSubmittingReferralDecision(true);
    try {
      await updateDoc(doc(db, 'referrals', referral.id), {
        paymentProofStatus: 'approved',
        paymentProofRejectionReason: ''
      });
      setSelectedReferralReview(null);
      setSuccessMessage(`Payment proof for ${referral.referredName || referral.referredEmail} approved successfully!`);
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${referral.id}`);
    } finally {
      setIsSubmittingReferralDecision(false);
    }
  };

  const handleRejectPaymentProof = async (referral: ReferralJoin, reason: string) => {
    if (!auth.currentUser || (referral.referrerId !== auth.currentUser.uid && !isMainAdmin)) return;
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      alert('Please provide a reason for rejecting payment proof.');
      return;
    }
    setIsSubmittingReferralDecision(true);
    try {
      await updateDoc(doc(db, 'referrals', referral.id), {
        paymentProofStatus: 'rejected',
        paymentProofRejectionReason: trimmedReason.slice(0, 500)
      });
      setSelectedReferralReview(null);
      setSuccessMessage('Payment proof rejected');
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${referral.id}`);
    } finally {
      setIsSubmittingReferralDecision(false);
    }
  };

  const handlePaymentProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const newDocs: ReferralIdDocument[] = [];
    const filesArr = Array.from(files);
    let loadedCount = 0;
    filesArr.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        if (dataUrl) {
          newDocs.push({
            name: file.name,
            fileType: file.type || 'application/octet-stream',
            dataUrl
          });
        }
        loadedCount++;
        if (loadedCount === filesArr.length) {
          setPaymentProofFiles(prev => [...prev, ...newDocs].slice(0, 5));
        }
      };
      reader.onerror = () => {
        loadedCount++;
        if (loadedCount === filesArr.length && newDocs.length > 0) {
          setPaymentProofFiles(prev => [...prev, ...newDocs].slice(0, 5));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleUploadPaymentProofSubmit = async () => {
    if (!currentUid || paymentProofFiles.length === 0 || !myReferralRecord) return;
    setIsSubmittingPaymentProof(true);
    try {
      const uploadedProofs = await Promise.all(
        paymentProofFiles.slice(0, 5).map(async (docItem) => ({
          ...docItem,
          dataUrl: await uploadDocumentToStorage(currentUid, 'payment-proofs', docItem.dataUrl, docItem.name, docItem.fileType),
        }))
      );
      await updateDoc(doc(db, 'referrals', currentUid), {
        paymentProofDocuments: uploadedProofs,
        paymentProofStatus: 'pending',
        paymentProofRejectionReason: '',
        resubmittedAt: new Date().toISOString()
      });
      setMyReferralRecord(prev => prev ? {
        ...prev,
        paymentProofDocuments: uploadedProofs,
        paymentProofStatus: 'pending',
        paymentProofRejectionReason: ''
      } : prev);
      setPaymentProofFiles([]);
      setPaymentProofCongratModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${currentUid}`);
    } finally {
      setIsSubmittingPaymentProof(false);
    }
  };

  const syncProviderVerifiedForUser = async (targetUid: string, verified: boolean) => {
    if (!targetUid) return;
    const svcIds = services.filter((s) => s.userId === targetUid).map((s) => s.id);
    const mktIds = marketListings.filter((m) => m.userId === targetUid).map((m) => m.id);
    if (svcIds.length > 0) {
      setServices((prev) => prev.map((s) => (s.userId === targetUid ? { ...s, providerVerified: verified } : s)));
      await Promise.allSettled(svcIds.map((id) => updateDoc(doc(db, 'services', id), { providerVerified: verified })));
    }
    if (mktIds.length > 0) {
      setMarketListings((prev) => prev.map((m) => (m.userId === targetUid ? { ...m, providerVerified: verified } : m)));
      await Promise.allSettled(mktIds.map((id) => updateDoc(doc(db, 'marketListings', id), { providerVerified: verified })));
    }
  };

  const handleSetReferralPartStatus = async (
    referral: ReferralJoin,
    part: 'selfie' | 'id',
    nextStatus: 'approved' | 'rejected'
  ) => {
    if (!auth.currentUser || (referral.referrerId !== auth.currentUser.uid && !isMainAdmin)) return;
    setIsSubmittingReferralDecision(true);
    try {
      const currentStatuses = resolveReferralItemStatuses(referral);
      const nextSelfieStatus = part === 'selfie' ? nextStatus : currentStatuses.selfieStatus;
      const nextIdStatus = part === 'id' ? nextStatus : currentStatuses.idStatus;
      await updateDoc(doc(db, 'referrals', referral.id), {
        selfieStatus: nextSelfieStatus,
        idStatus: nextIdStatus,
      });
      setSelectedReferralReview((prev) =>
        prev && prev.id === referral.id
          ? { ...prev, selfieStatus: nextSelfieStatus, idStatus: nextIdStatus }
          : prev
      );
      if (nextStatus === 'rejected') {
        setReferralRejectTarget(
          nextSelfieStatus === 'rejected' && nextIdStatus === 'rejected'
            ? 'both'
            : part === 'selfie'
              ? 'selfie'
              : 'id'
        );
        setRejectReasonMode(true);
        setFreezeReasonMode(false);
        if (!referralRejectReason.trim()) {
          setReferralRejectReason(
            part === 'selfie' ? 'Face selfie is blurry or unclear' : 'ID document is blurry or unreadable'
          );
        }
      }
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${referral.id}`);
    } finally {
      setIsSubmittingReferralDecision(false);
    }
  };

  const handleApproveReferral = async (referral: ReferralJoin) => {
    if (!auth.currentUser || (referral.referrerId !== auth.currentUser.uid && !isMainAdmin)) return;
    setIsSubmittingReferralDecision(true);
    try {
      const reviewedAt = new Date().toISOString();
      await updateDoc(doc(db, 'referrals', referral.id), {
        status: 'approved',
        selfieStatus: 'approved',
        idStatus: 'approved',
        rejectionReason: '',
        frozenReason: '',
        reviewedAt
      });
      if (referral.referredUserId) {
        void syncProviderVerifiedForUser(referral.referredUserId, true);
      }
      setSelectedReferralReview(null);
      setRejectReasonMode(false);
      setFreezeReasonMode(false);
      setReferralRejectReason('');
      setReferralRejectTarget('both');
      setReferralFreezeReason('');
      setFocusedAttachment(null);
      setSuccessMessage(`Referral ${referral.referredName || referral.referredEmail} has been approved!`);
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${referral.id}`);
    } finally {
      setIsSubmittingReferralDecision(false);
    }
  };

  const handleRejectReferralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReferralReview || !auth.currentUser || (selectedReferralReview.referrerId !== auth.currentUser.uid && !isMainAdmin)) return;
    const trimmedReason = referralRejectReason.trim();
    if (!trimmedReason) {
      alert('Please enter or select a reason for rejection.');
      return;
    }
    setIsSubmittingReferralDecision(true);
    try {
      const reviewedAt = new Date().toISOString();
      const nextSelfieStatus: 'approved' | 'rejected' = referralRejectTarget === 'id' ? 'approved' : 'rejected';
      const nextIdStatus: 'approved' | 'rejected' = referralRejectTarget === 'selfie' ? 'approved' : 'rejected';
      await updateDoc(doc(db, 'referrals', selectedReferralReview.id), {
        status: 'rejected',
        selfieStatus: nextSelfieStatus,
        idStatus: nextIdStatus,
        rejectionReason: trimmedReason.slice(0, 500),
        frozenReason: '',
        reviewedAt
      });
      if (selectedReferralReview.referredUserId) {
        void syncProviderVerifiedForUser(selectedReferralReview.referredUserId, false);
      }
      setSelectedReferralReview(null);
      setRejectReasonMode(false);
      setFreezeReasonMode(false);
      setReferralRejectReason('');
      setReferralRejectTarget('both');
      setReferralFreezeReason('');
      setFocusedAttachment(null);
      setSuccessMessage('Rejected');
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${selectedReferralReview.id}`);
    } finally {
      setIsSubmittingReferralDecision(false);
    }
  };

  const handleToggleFreezeReferral = async (referral: ReferralJoin, customFreezeReason?: string) => {
    if (!auth.currentUser || (referral.referrerId !== auth.currentUser.uid && !isMainAdmin)) return;
    const isCurrentlyFrozen = referral.status === 'frozen';
    setIsSubmittingReferralDecision(true);
    try {
      const reviewedAt = new Date().toISOString();
      if (isCurrentlyFrozen) {
        await updateDoc(doc(db, 'referrals', referral.id), {
          status: 'approved',
          frozenReason: '',
          reviewedAt
        });
        setSuccessMessage(`Referral account ${referral.referredName || referral.referredEmail} has been unfrozen.`);
      } else {
        await updateDoc(doc(db, 'referrals', referral.id), {
          status: 'frozen',
          frozenReason: (customFreezeReason || 'Account frozen by referrer').trim().slice(0, 500),
          reviewedAt
        });
        setSuccessMessage(`Referral account ${referral.referredName || referral.referredEmail} has been frozen.`);
      }
      setFreezeReasonMode(false);
      setReferralFreezeReason('');
      setSelectedReferralReview(null);
      setFocusedAttachment(null);
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `referrals/${referral.id}`);
    } finally {
      setIsSubmittingReferralDecision(false);
    }
  };

  const handleMainAdminUnfreezeUser = async (targetUid: string) => {
    if (!auth.currentUser || !isMainAdmin) return;
    setIsUnfreezingUserUid(targetUid);
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        isFrozen: false,
        frozenReason: '',
        warningCount: 0
      });
      setFrozenUsersList((prev) => prev.filter((u) => u.uid !== targetUid));
      setSuccessMessage('User account unfrozen and warnings reset to 0.');
      setSuccessModalOpen(true);
    } catch (err) {
      handleDbError(err, DbOperationType.UPDATE, `users/${targetUid}`);
    } finally {
      setIsUnfreezingUserUid(null);
    }
  };

  const perReferralProfit = customSubMonthlyFee > 0 ? customSubMonthlyFee : getSubscriptionProfitPerReferral(activeCurrency);
  const approvedReferralsCount = useMemo(
    () => joinedReferrals.filter(r => String(r.status || '').trim().toLowerCase() === 'approved').length,
    [joinedReferrals]
  );
  const totalSubscriptionProfitBalance = approvedReferralsCount * perReferralProfit;

  const filteredJoinedReferrals = joinedReferrals.filter(ref => {
    if (referralStatusFilter === 'escalated') {
      if (!ref.routedToMainAdmin) return false;
    } else if (referralStatusFilter !== 'all' && ref.status !== referralStatusFilter) {
      return false;
    }
    const q = referralsQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (ref.referredName || '').toLowerCase().includes(q) ||
      (ref.referredEmail || '').toLowerCase().includes(q) ||
      (ref.referredLocation || '').toLowerCase().includes(q) ||
      (ref.referredContact || '').toLowerCase().includes(q) ||
      (ref.originalReferrerEmail || '').toLowerCase().includes(q) ||
      (ref.originalReferrerName || '').toLowerCase().includes(q) ||
      ref.status.toLowerCase().includes(q) ||
      (ref.rejectionReason || '').toLowerCase().includes(q) ||
      (ref.frozenReason || '').toLowerCase().includes(q)
    );
  });

  const filteredMarketItems = marketListings.filter(item => {
    if (item.type !== 'market') return false;
    const q = marketQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.priceOrReward || '').toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q) ||
      (item.providerName || '').toLowerCase().includes(q)
    );
  });

  if (currentRoute === '/privacy') {
    return (
      <PrivacyPolicy
        onBack={() => navigateToRoute('/')}
        onNavigateTerms={() => navigateToRoute('/terms')}
      />
    );
  }

  if (currentRoute === '/terms') {
    return (
      <TermsOfService
        onBack={() => navigateToRoute('/')}
        onNavigatePrivacy={() => navigateToRoute('/privacy')}
      />
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', margin: 0, padding: 0, overflow: 'hidden', fontFamily: 'sans-serif', backgroundColor: '#ffffff', color: '#000000' }}>

      {/* 5-SECOND NEWGIGS INTRO SPLASH SCREEN WITH BLURRED MOVING WALLPAPER */}
      {showLaunchSplash && (
        <div
          aria-label="NewGiGs Loading Screen"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#020617',
            opacity: splashFadingOut ? 0 : 1,
            transition: 'opacity 0.45s ease-out',
            pointerEvents: splashFadingOut ? 'none' : 'auto',
            padding: '24px',
            boxSizing: 'border-box'
          }}
        >
          {/* Fallback Moving Gradient Mesh */}
          <div
            className="splash-motion-layer"
            style={{
              position: 'absolute',
              inset: '-15%',
              background: 'radial-gradient(circle at 24% 30%, rgba(16, 185, 129, 0.45), transparent 48%), radial-gradient(circle at 76% 65%, rgba(37, 99, 235, 0.5), transparent 52%), radial-gradient(circle at 50% 85%, rgba(245, 158, 11, 0.35), transparent 45%), linear-gradient(135deg, #020617 0%, #0f172a 55%, #064e3b 100%)',
              filter: 'blur(36px)',
              animation: 'splashAuroraShift 5.2s ease-in-out infinite alternate',
              zIndex: 0
            }}
          />

          {/* Moving Blurred Wallpaper Image */}
          {!splashWallpaperError && (
            <img
              src={splashWallpaperImg}
              alt="NewGiGs atmospheric cityscape background"
              referrerPolicy="no-referrer"
              onError={() => setSplashWallpaperError(true)}
              className="splash-motion-layer"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'blur(16px) saturate(1.22) brightness(0.88)',
                animation: 'splashWallpaperDrift 5.2s ease-in-out infinite alternate',
                transformOrigin: 'center center',
                zIndex: 1
              }}
            />
          )}

          {/* Secondary Moving Blurred Accent Glow Layer */}
          <div
            className="splash-motion-layer"
            style={{
              position: 'absolute',
              inset: '-10%',
              background: 'radial-gradient(circle at 30% 40%, rgba(56, 189, 248, 0.24), transparent 42%), radial-gradient(circle at 70% 55%, rgba(16, 185, 129, 0.24), transparent 44%)',
              filter: 'blur(42px)',
              animation: 'splashAuroraShift 4.8s ease-in-out infinite alternate-reverse',
              zIndex: 2,
              pointerEvents: 'none'
            }}
          />

          {/* Measured Contrast Scrim */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(180deg, rgba(2, 6, 23, 0.48) 0%, rgba(2, 6, 23, 0.38) 50%, rgba(2, 6, 23, 0.72) 100%)',
              backdropFilter: 'blur(8px)',
              zIndex: 3,
              pointerEvents: 'none'
            }}
          />

          {/* Centered NewGiGs Wordmark Anchor */}
          <div
            style={{
              position: 'relative',
              zIndex: 4,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              animation: 'splashTitleReveal 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            }}
          >
            <h1
              style={{
                fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                fontSize: 'clamp(2.85rem, 9vw, 4.75rem)',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                margin: 0,
                color: '#ffffff',
                textShadow: '0 8px 28px rgba(2, 6, 23, 0.55)'
              }}
            >
              New<span style={{ color: '#34d399' }}>GiGs</span>
            </h1>

            <div
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                marginTop: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                fontWeight: 500,
                color: 'rgba(241, 245, 249, 0.88)',
                letterSpacing: '0.02em'
              }}
            >
              <span>Local Services</span>
              <span aria-hidden="true">·</span>
              <span>Market</span>
              <span aria-hidden="true">·</span>
              <span>Live Map</span>
            </div>

            {/* 5-Second Progress Indicator */}
            <div
              style={{
                width: '164px',
                height: '3px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                overflow: 'hidden',
                marginTop: '28px'
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background: 'linear-gradient(90deg, #34d399 0%, #38bdf8 100%)',
                  transformOrigin: 'left center',
                  animation: 'splashProgressFill 4.65s linear forwards'
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* POP-UP BOARD: EXPLAINS APP IS SELF-FUNDED, SAFE & TRUSTED */}
      {showTrustBoard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="NewGiGs Safe & Self-Funded Information Board"
          onClick={() => {
            playClickSound();
            setShowTrustBoard(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9995,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            animation: 'fadeIn 0.28s ease-out'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '26px',
              width: '100%',
              maxWidth: '470px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '24px 22px',
              boxShadow: '0 25px 60px -12px rgba(15, 23, 42, 0.45)',
              border: '1.5px solid #d1fae5',
              position: 'relative',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              animation: 'bounceIn 0.32s ease-out'
            }}
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setShowTrustBoard(false);
              }}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#f1f5f9',
                color: '#64748b',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'background-color 0.2s'
              }}
              title="Close"
              aria-label="Close Trust Board"
            >
              <X style={{ width: '18px', height: '18px' }} />
            </button>

            {/* Header Badge & Title */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', paddingRight: '36px' }}>
              <div style={{
                width: '52px',
                height: '52px',
                borderRadius: '16px',
                backgroundColor: '#ecfdf5',
                color: '#059669',
                border: '1.5px solid #a7f3d0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.18)'
              }}>
                <ShieldCheck style={{ width: '28px', height: '28px' }} />
              </div>
              <div>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '10px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: '#047857',
                  backgroundColor: '#d1fae5',
                  padding: '3px 9px',
                  borderRadius: '9999px',
                  marginBottom: '4px'
                }}>
                  <Sparkles style={{ width: '11px', height: '11px' }} /> 100% Self-Funded &amp; Trusted
                </span>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: '2px 0 0 0', lineHeight: 1.25 }}>
                  Welcome to NewGiGs
                </h3>
                <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>
                  Independent, Safe &amp; Community Verified
                </p>
              </div>
            </div>

            {/* Main Statement Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Card 1: 100% Self-Funded */}
              <div style={{
                backgroundColor: '#f8fafc',
                borderRadius: '16px',
                padding: '14px 16px',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Award style={{ width: '15px', height: '15px' }} />
                  </div>
                  <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                    100% Independently Self-Funded
                  </h4>
                </div>
                <p style={{ fontSize: '12px', color: '#334155', lineHeight: 1.5, margin: 0 }}>
                  NewGiGs is wholly self-funded and community-focused. We operate without corporate venture pressure or surveillance ad models, and <strong>we never sell or monetize your personal information</strong> to third parties.
                </p>
              </div>

              {/* Card 2: Safe & Identity-Verified */}
              <div style={{
                backgroundColor: '#f0fdf4',
                borderRadius: '16px',
                padding: '14px 16px',
                border: '1px solid #bbf7d0',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <ShieldCheck style={{ width: '15px', height: '15px' }} />
                  </div>
                  <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#14532d', margin: 0 }}>
                    Safe, Scam-Free &amp; Verified
                  </h4>
                </div>
                <p style={{ fontSize: '12px', color: '#166534', lineHeight: 1.5, margin: 0 }}>
                  Every service provider, marketplace seller, and referral passes live face selfie validation and official ID document checks. This protects our community from fraud, spam bots, and fake listings.
                </p>
              </div>

              {/* Card 3: Transparent Community Trust Network */}
              <div style={{
                backgroundColor: '#eff6ff',
                borderRadius: '16px',
                padding: '14px 16px',
                border: '1px solid #bfdbfe',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#dbeafe', color: '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Users style={{ width: '15px', height: '15px' }} />
                  </div>
                  <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#1e3a8a', margin: 0 }}>
                    Trusted Local Community
                  </h4>
                </div>
                <p style={{ fontSize: '12px', color: '#1e40af', lineHeight: 1.5, margin: 0 }}>
                  Directly connect with local tradespeople, explore local market goods with photo slideshows, and track service arrivals with real-time road navigation so you always know who is arriving.
                </p>
              </div>
            </div>

            {/* Trust Checklist Bullets */}
            <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#334155' }}>
                <CheckCircle2 style={{ width: '15px', height: '15px', color: '#059669', flexShrink: 0 }} />
                <span>Zero third-party trackers or corporate data harvesting</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#334155' }}>
                <CheckCircle2 style={{ width: '15px', height: '15px', color: '#059669', flexShrink: 0 }} />
                <span>Mandatory live face selfie &amp; ID verification checks</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#334155' }}>
                <CheckCircle2 style={{ width: '15px', height: '15px', color: '#059669', flexShrink: 0 }} />
                <span>Transparent referral profits &amp; direct community connections</span>
              </div>
            </div>

            {/* Action Button */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setShowTrustBoard(false);
              }}
              style={{
                width: '100%',
                padding: '13px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '14px',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(15, 23, 42, 0.25)',
                transition: 'transform 0.1s ease'
              }}
            >
              <CheckCircle2 style={{ width: '16px', height: '16px', color: '#34d399' }} />
              Got It, Continue to NewGiGs
            </button>
          </div>
        </div>
      )}
      
      {/* MAIN CONTENT AREA */}
      <div style={{ position: 'absolute', inset: 0, bottom: hideBottomNav ? 0 : '72px' }}>
        {/* GiGs Tab (Map View) */}
        <div style={{ display: activeTab === 'gigs' ? 'block' : 'none', width: '100%', height: '100%', position: 'relative', overflow: 'hidden', isolation: 'isolate' }}>
          <div style={{ position: 'absolute', inset: 0, zIndex: 1, isolation: 'isolate', overflow: 'hidden' }}>
            <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'relative', zIndex: 1 }} />
          </div>

          {/* LIVE ROAD NAVIGATION HUD (Shown when service accepts hire request) */}
          {navigationActive && activeHireRequest && (
            <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1050, width: '92%', maxWidth: '480px', backgroundColor: 'rgba(255, 255, 255, 0.96)', backdropFilter: 'blur(14px)', borderRadius: '20px', padding: '14px 16px', boxShadow: '0 12px 30px rgba(0, 0, 0, 0.22)', border: '1px solid rgba(255, 255, 255, 0.9)', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                  <div style={{ position: 'relative', width: '40px', height: '40px', flexShrink: 0 }}>
                    {activeHireRequest.serviceProviderLogo ? (
                      <img src={activeHireRequest.serviceProviderLogo} alt="Service" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #2563eb', display: 'block' }} />
                    ) : (
                      <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Car style={{ width: '20px', height: '20px' }} />
                      </div>
                    )}
                    {isOwnerVerifiedBadge(activeHireRequest.serviceProviderId, true) && renderGreenVerifiedBadge(14, -2)}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {activeHireRequest.serviceName}
                      </span>
                      <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '9999px', backgroundColor: hasArrived ? '#d1fae5' : '#dbeafe', color: hasArrived ? '#059669' : '#1d4ed8', flexShrink: 0 }}>
                        {hasArrived ? 'Arrived' : 'En Route'}
                      </span>
                    </div>
                    <p style={{ fontSize: '11px', color: '#475569', margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      🎯 To: {activeHireRequest.destination}
                    </p>
                  </div>
                </div>

                {/* Track Service Button */}
                {serviceCurrentLoc && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      if (mapInstanceRef.current && serviceCurrentLoc) {
                        try {
                          mapInstanceRef.current.flyTo(serviceCurrentLoc, 16, { animate: true, duration: 0.8 });
                        } catch {}
                      }
                    }}
                    style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                    title="Center on moving service"
                  >
                    <Navigation style={{ width: '16px', height: '16px' }} />
                  </button>
                )}
              </div>

              {/* Distance & ETA Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f8fafc', borderRadius: '12px', padding: '8px 12px', marginBottom: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#0f172a', fontWeight: 600 }}>
                  <MapPin style={{ width: '14px', height: '14px', color: '#2563eb' }} />
                  <span>{remainingDistance}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#059669', fontWeight: 700 }}>
                  <Clock style={{ width: '14px', height: '14px' }} />
                  <span>ETA: {remainingEta}</span>
                </div>
              </div>

              {/* Navigation Actions: Cancel (Hidden once arrived at location) + GiG Completed (User Only) */}
              <div style={{ display: 'flex', gap: '8px' }}>
                {!hasArrived && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleOpenCancelModal();
                    }}
                    style={{ flex: 1, padding: '9px 10px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                  >
                    <X style={{ width: '14px', height: '14px' }} /> Cancel Navigation
                  </button>
                )}

                {activeHireRequest.clientId === (currentUid || auth.currentUser?.uid) ? (
                  <button
                    type="button"
                    onClick={async () => {
                      playClickSound();
                      if (activeHireRequest.requestKind === 'market_buy') {
                        const completedId = activeHireRequest.id;
                        const completedTitle = activeHireRequest.serviceName;
                        const listingId = activeHireRequest.serviceId;
                        const matchingListing = marketListings.find(m => m.id === listingId);
                        try {
                          await updateDoc(doc(db, 'hireRequests', completedId), {
                            status: 'completed',
                            serviceNotified: false,
                            updatedAt: new Date().toISOString()
                          });
                        } catch (err) {
                          console.warn('Error completing market buy navigation:', err);
                        }
                        setWaitingForAccept(false);
                        setIncomingHireRequest(null);
                        setNavigationActive(false);
                        setRatingModalOpen(false);
                        setActiveHireRequest(null);
                        clearNavigationFromMap();
                        dismissedPurchasedRemovalIdsRef.current.add(completedId);
                        setPurchasedItemRemovalModal({
                          listingId: listingId || '',
                          itemTitle: completedTitle || matchingListing?.title || 'Purchased Item',
                          image: matchingListing?.images?.[0] || activeHireRequest.serviceProviderLogo,
                          price: matchingListing?.priceOrReward,
                          buyerName: activeHireRequest.clientName || 'Buyer'
                        });
                        return;
                      }
                      setSelectedRating(5);
                      setHoverRating(0);
                      setRatingFeedback('');
                      setRatingModalOpen(true);
                    }}
                    style={{ flex: 1, padding: '9px 10px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', boxShadow: '0 4px 10px rgba(5, 150, 105, 0.3)' }}
                  >
                    <CheckCircle2 style={{ width: '14px', height: '14px' }} /> {activeHireRequest.requestKind === 'market_buy' ? 'Purchase Completed' : 'GiG Completed'}
                  </button>
                ) : (
                  <div style={{ flex: 1, padding: '9px 10px', backgroundColor: '#f1f5f9', color: '#64748b', borderRadius: '10px', fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                    {activeHireRequest.requestKind === 'market_buy' ? 'Owner confirms purchase' : 'Client completes GiG'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Active Searched Location Filter Banner */}
          {searchedAreaFilter && !navigationActive && !searchOpen && (
            <div style={{ position: 'absolute', top: 'max(18px, calc(env(safe-area-inset-top, 0px) + 12px))', left: '16px', maxWidth: 'calc(100% - 140px)', zIndex: 1400, transform: 'translate3d(0, 0, 0)', backgroundColor: 'rgba(15, 23, 42, 0.92)', backdropFilter: 'blur(10px)', color: '#ffffff', borderRadius: '9999px', padding: '7px 12px', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 8px 20px rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.18)' }}>
              <MapPin style={{ width: '14px', height: '14px', color: '#38bdf8', flexShrink: 0 }} />
              <span style={{ fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }}>
                {searchedAreaFilter.shortName} ({searchedAreaServices.length} svc • {searchedAreaMarketItems.length} items)
              </span>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSearchedLocationResultsOpen(true);
                }}
                style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '9999px', padding: '3px 9px', fontSize: '10px', fontWeight: 800, cursor: 'pointer', flexShrink: 0 }}
              >
                View List
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSearchedAreaFilter(null);
                  setSearchedLocationResultsOpen(false);
                  if (searchAreaMarkerRef.current && mapInstanceRef.current) {
                    try { mapInstanceRef.current.removeLayer(searchAreaMarkerRef.current); } catch {}
                    searchAreaMarkerRef.current = null;
                  }
                }}
                style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: '#ffffff', border: 'none', borderRadius: '9999px', padding: '3px 8px', fontSize: '10px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                title="Reset to my location"
              >
                Reset
              </button>
            </div>
          )}

          {/* Collapsible Search Bar Popup with Suggestions (all map icons hidden while searching or navigating) */}
          {searchOpen && !navigationActive && (
            <div style={{ position: 'absolute', top: 'max(18px, calc(env(safe-area-inset-top, 0px) + 12px))', left: '16px', right: '16px', zIndex: 1500, transform: 'translate3d(0, 0, 0)', maxWidth: '520px', margin: '0 auto' }}>
              <form onSubmit={handleSearchSubmit} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: 'rgba(255, 255, 255, 0.96)', backdropFilter: 'blur(12px)', borderRadius: '9999px', padding: '8px 10px 8px 16px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.2)', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleMapSearchInputChange(e.target.value)}
                  placeholder="Search area, address, city, or province..."
                  autoFocus
                  style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000', minWidth: 0 }}
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  onClick={() => playClickSound()}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'transform 0.2s', flexShrink: 0 }}
                  title="Search"
                  aria-label="Submit search"
                >
                  {isSearching ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : <Search style={{ width: '18px', height: '18px' }} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSearchOpen(false);
                  }}
                  style={{ backgroundColor: '#f1f5f9', border: 'none', borderRadius: '50%', width: '28px', height: '28px', cursor: 'pointer', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                  title="Close Search"
                  aria-label="Close Search"
                >
                  <X style={{ width: '15px', height: '15px' }} />
                </button>

                {mapSearchSuggestions.length > 0 && (
                  <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', marginTop: '6px', backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #cbd5e1', boxShadow: '0 12px 30px rgba(0,0,0,0.15)', zIndex: 1030, maxHeight: '200px', overflowY: 'auto' }}>
                    {mapSearchSuggestions.map((sugg: any, sIdx: number) => (
                      <div
                        key={`map_sugg_${sIdx}`}
                        onClick={() => handleSelectMapSuggestion(sugg)}
                        style={{ padding: '10px 14px', fontSize: '13px', color: '#0f172a', borderBottom: sIdx < mapSearchSuggestions.length - 1 ? '1px solid #f1f5f9' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f1f5f9')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                      >
                        <MapPin style={{ width: '14px', height: '14px', color: '#2563eb', flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sugg.display_name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Post-Search Question Card: Ask if user wants to see items & services in searched location */}
          {searchedLocationPrompt && !searchOpen && !navigationActive && (
            <div style={{ position: 'absolute', top: '74px', left: '50%', transform: 'translateX(-50%)', zIndex: 1030, width: '90%', maxWidth: '390px', backgroundColor: 'rgba(255, 255, 255, 0.97)', backdropFilter: 'blur(14px)', borderRadius: '20px', padding: '16px', boxShadow: '0 18px 40px rgba(15, 23, 42, 0.28)', border: '1.5px solid #bfdbfe', animation: 'bounceIn 0.35s ease-out', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <MapPin style={{ width: '18px', height: '18px' }} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {searchedLocationPrompt.shortName}
                  </h4>
                  <p style={{ fontSize: '12px', color: '#475569', margin: '3px 0 0 0', lineHeight: 1.4 }}>
                    Would you like to see items and services available in this location?
                  </p>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '10px', fontWeight: 700, backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '2px 8px', borderRadius: '9999px' }}>
                      {promptAvailableServicesCount} Service{promptAvailableServicesCount === 1 ? '' : 's'}
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 700, backgroundColor: '#d1fae5', color: '#047857', padding: '2px 8px', borderRadius: '9999px' }}>
                      {promptAvailableItemsCount} Market Item{promptAvailableItemsCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSearchedLocationPrompt(null);
                  }}
                  style={{ flex: 1, padding: '9px 10px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  No, Just Map
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSearchedAreaFilter(searchedLocationPrompt);
                    setSearchedLocationPrompt(null);
                    setSearchedResultsTab('all');
                    setSearchedLocationResultsOpen(true);
                  }}
                  style={{ flex: 1.4, padding: '9px 10px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)' }}
                >
                  Yes, Show Available
                </button>
              </div>
            </div>
          )}

          {/* Top-Right Corner: Search Icon next to Dancing Notification Bell (hidden while searching, navigating, or when nearby gigs screen is open) */}
          {!searchOpen && !nearbyGigsDrawerOpen && !navigationActive && (
            <div style={{ position: 'absolute', top: 'max(18px, calc(env(safe-area-inset-top, 0px) + 12px))', right: '16px', zIndex: 1500, transform: 'translate3d(0, 0, 0)', WebkitTransform: 'translate3d(0, 0, 0)', display: 'flex', alignItems: 'center', gap: '10px', pointerEvents: 'auto' }}>
              {/* Search Toggle Bubble next to Bell */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSearchOpen(true);
                }}
                style={{ width: '44px', height: '44px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.96)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                title="Search Location"
                aria-label="Search Location"
              >
                <Search style={{ width: '19px', height: '19px' }} />
              </button>

              {/* Notification Bell Bubble in Top-Right Corner */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setNotificationsModalOpen(true);
                  setBellRinging(false);
                }}
                style={{
                  position: 'relative',
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  backgroundColor: isBellGlowing ? '#fef3c7' : notificationsModalOpen ? '#000000' : 'rgba(255, 255, 255, 0.96)',
                  color: isBellGlowing ? '#b45309' : notificationsModalOpen ? '#ffffff' : '#000000',
                  border: isBellGlowing ? '2px solid #f59e0b' : '1px solid rgba(0, 0, 0, 0.15)',
                  boxShadow: isBellGlowing ? undefined : '0 6px 20px rgba(0, 0, 0, 0.2)',
                  animation: isBellGlowing ? 'bellGlowPulse 1.6s infinite' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                title={notificationsEnabled ? `Notifications (${unreadPostNotifCount} new)` : 'Notifications (Muted in Settings)'}
                aria-label="Notifications"
              >
                <Bell
                  style={{
                    width: '19px',
                    height: '19px',
                    animation: isBellDancing ? 'bellDance 0.9s ease-in-out infinite' : 'none',
                    transformOrigin: 'top center'
                  }}
                />
                {notificationsEnabled && unreadPostNotifCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '-4px',
                      right: '-4px',
                      minWidth: '19px',
                      height: '19px',
                      borderRadius: '9999px',
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      fontSize: '10px',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                      border: '2px solid #ffffff',
                      boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)'
                    }}
                  >
                    {unreadPostNotifCount > 9 ? '9+' : unreadPostNotifCount}
                  </span>
                )}
              </button>
            </div>
          )}

          {/* Bottom-Right Map Controls positioned safely above bottom menu bar (hidden while searching or navigating) */}
          {!searchOpen && !navigationActive && (
            <div style={{ position: 'absolute', bottom: '76px', right: '24px', zIndex: 1400, transform: 'translate3d(0, 0, 0)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Satellite View Toggle Bubble */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setIsSatellite(!isSatellite);
                }}
                style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: isSatellite ? '#000000' : 'rgba(255, 255, 255, 0.95)', color: isSatellite ? '#ffffff' : '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                title={isSatellite ? 'Switch to Standard Map' : 'Switch to Satellite View'}
              >
                <Globe style={{ width: '20px', height: '20px' }} />
              </button>

              {/* My Location Bubble */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleCenterUser();
                }}
                style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                title="Center on My Location"
              >
                <Crosshair style={{ width: '20px', height: '20px' }} />
              </button>

              {/* Zoom In Bubble */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleZoomIn();
                }}
                style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                title="Zoom In"
              >
                <Plus style={{ width: '20px', height: '20px' }} />
              </button>

              {/* Zoom Out Bubble */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleZoomOut();
                }}
                style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                title="Zoom Out"
              >
                <Minus style={{ width: '20px', height: '20px' }} />
              </button>
            </div>
          )}

          {/* Bottom-Left Floating "Create GiG" Button in GiGs Map Feature (Smaller, Icon Only) */}
          {!navigationActive && !searchOpen && (
            <div style={{ position: 'absolute', bottom: '86px', left: '18px', zIndex: 1400, transform: 'translate3d(0, 0, 0)' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleCreateService('gig');
                }}
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  border: '2px solid rgba(255, 255, 255, 0.95)',
                  boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                }}
                title="Create a GiG Post on Map"
                aria-label="Create a GiG Post on Map"
              >
                <Plus style={{ width: '20px', height: '20px', strokeWidth: 3 }} />
              </button>
            </div>
          )}

          {/* Pending Market Requests Floating Pill on Map for Item Owners */}
          {!navigationActive && !searchOpen && incomingMarketRequests.some(r => r.status === 'pending') && (
            <button
              type="button"
              onClick={() => {
                playClickSound();
                const firstPending = incomingMarketRequests.find(r => r.status === 'pending');
                if (firstPending) {
                  dismissedOwnerMarketPopupIdsRef.current.delete(firstPending.id);
                  setOwnerPopupReplyInput('');
                  setActiveOwnerMarketPopup(firstPending);
                } else {
                  setMarketRequestsDrawerOpen(true);
                }
              }}
              style={{
                position: 'absolute',
                top: 'max(18px, calc(env(safe-area-inset-top, 0px) + 12px))',
                left: '16px',
                maxWidth: 'calc(100% - 140px)',
                zIndex: 1400,
                transform: 'translate3d(0, 0, 0)',
                backgroundColor: '#059669',
                color: '#ffffff',
                border: '2px solid #ffffff',
                borderRadius: '9999px',
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 8px 22px rgba(5, 150, 105, 0.45)',
                animation: 'bounceIn 0.4s ease-out'
              }}
            >
              <Bell style={{ width: '15px', height: '15px', animation: notificationsEnabled ? 'bellDance 0.9s ease-in-out infinite' : 'none', transformOrigin: 'top center' }} />
              {incomingMarketRequests.filter(r => r.status === 'pending').length} Item Request{incomingMarketRequests.filter(r => r.status === 'pending').length > 1 ? 's' : ''}
            </button>
          )}

          {/* FLOATING MAP ITEM SLIDESHOW PREVIEW CARD (When viewing a Market listing on the map) */}
          {focusedMapMarketItem && !navigationActive && (() => {
            const liveMapItem = marketListings.find(m => m.id === focusedMapMarketItem.id) || focusedMapMarketItem;
            const slideImgs = (liveMapItem.images || []).slice(0, 4);
            const activeIdx = slideImgs.length > 0 ? mapSlideIndex % slideImgs.length : 0;
            const isMapItemOwner = Boolean(liveMapItem.userId && liveMapItem.userId === (currentUid || auth.currentUser?.uid));
            const mapDisplayPrice = liveMapItem.priceOrReward
              ? formatPriceWithCurrencySymbol(liveMapItem.priceOrReward, activeCurrency, liveMapItem.currencyCode)
              : '';
            return (
              <div style={{
                position: 'absolute',
                bottom: '74px',
                left: '16px',
                zIndex: 1015,
                width: '305px',
                maxWidth: 'calc(100vw - 96px)',
                backgroundColor: 'rgba(255, 255, 255, 0.97)',
                backdropFilter: 'blur(12px)',
                borderRadius: '18px',
                overflow: 'hidden',
                boxShadow: '0 14px 34px rgba(15, 23, 42, 0.25)',
                border: '1.5px solid #a7f3d0',
                animation: 'bounceIn 0.35s ease-out',
                boxSizing: 'border-box'
              }}>
                {/* Slideshow Image Area */}
                <div style={{ position: 'relative', width: '100%', height: '132px', backgroundColor: '#ecfdf5', overflow: 'hidden' }}>
                  {slideImgs.length > 0 ? (
                    <>
                      {slideImgs.map((src, idx) => (
                        <img
                          key={idx}
                          src={src}
                          alt={`${liveMapItem.title} slide ${idx + 1}`}
                          onClick={() => {
                            playClickSound();
                            openFullScreenItemImages(slideImgs, activeIdx, liveMapItem.title, mapDisplayPrice);
                          }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            opacity: idx === activeIdx ? 1 : 0,
                            transition: 'opacity 0.45s ease',
                            cursor: 'zoom-in',
                            pointerEvents: idx === activeIdx ? 'auto' : 'none'
                          }}
                        />
                      ))}
                      {slideImgs.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playClickSound();
                            openFullScreenItemImages(slideImgs, activeIdx, liveMapItem.title, mapDisplayPrice);
                          }}
                          style={{ position: 'absolute', bottom: '8px', right: '8px', width: '26px', height: '26px', borderRadius: '7px', backgroundColor: 'rgba(15, 23, 42, 0.7)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 3 }}
                          title="View full screen"
                          aria-label="View image full screen"
                        >
                          <Maximize2 style={{ width: '13px', height: '13px' }} />
                        </button>
                      )}
                      {slideImgs.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setMapSlideIndex(prev => (prev - 1 + slideImgs.length) % slideImgs.length);
                            }}
                            style={{ position: 'absolute', left: '6px', top: '50%', transform: 'translateY(-50%)', width: '26px', height: '26px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.65)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                            aria-label="Previous photo"
                          >
                            <ChevronLeft style={{ width: '15px', height: '15px' }} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setMapSlideIndex(prev => (prev + 1) % slideImgs.length);
                            }}
                            style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', width: '26px', height: '26px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.65)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                            aria-label="Next photo"
                          >
                            <ChevronRight style={{ width: '15px', height: '15px' }} />
                          </button>
                          <div style={{ position: 'absolute', bottom: '6px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '4px', backgroundColor: 'rgba(15,23,42,0.55)', padding: '3px 7px', borderRadius: '9999px', zIndex: 2 }}>
                            {slideImgs.map((_, idx) => (
                              <span
                                key={idx}
                                onClick={() => setMapSlideIndex(idx)}
                                style={{ width: idx === activeIdx ? '12px' : '5px', height: '5px', borderRadius: '9999px', backgroundColor: idx === activeIdx ? '#10b981' : 'rgba(255,255,255,0.7)', transition: 'all 0.25s', cursor: 'pointer' }}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                      <ShoppingBag style={{ width: '34px', height: '34px' }} />
                    </div>
                  )}

                  {mapDisplayPrice && (
                    <div style={{ position: 'absolute', top: '8px', left: '8px', backgroundColor: '#059669', color: '#ffffff', fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', zIndex: 2 }}>
                      {mapDisplayPrice}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setFocusedMapMarketItem(null);
                    }}
                    style={{ position: 'absolute', top: '8px', right: '8px', width: '24px', height: '24px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.72)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 3 }}
                    title="Close preview"
                  >
                    <X style={{ width: '13px', height: '13px' }} />
                  </button>
                </div>

                {/* Details + Arrange Viewing / Buy Actions */}
                <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {liveMapItem.title}
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setSelectedMarketListing(liveMapItem);
                      }}
                      style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0, flexShrink: 0 }}
                    >
                      Details
                    </button>
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <MapPin style={{ width: '11px', height: '11px', color: '#059669', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{liveMapItem.location}</span>
                  </div>

                  {!isMapItemOwner ? (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleOpenMarketActionModal(liveMapItem, 'viewing');
                        }}
                        style={{ flex: 1, padding: '7px 6px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                      >
                        <Calendar style={{ width: '12px', height: '12px' }} /> Arrange Viewing
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleOpenMarketActionModal(liveMapItem, 'buy');
                        }}
                        style={{ flex: 1, padding: '7px 6px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                      >
                        <ShoppingBag style={{ width: '12px', height: '12px' }} /> Buy Item
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleOpenEditMarketListing(liveMapItem);
                        }}
                        style={{ flex: 1, padding: '7px 6px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                      >
                        <Edit3 style={{ width: '12px', height: '12px' }} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setMarketListingToDelete(liveMapItem);
                        }}
                        style={{ flex: 1, padding: '7px 6px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                      >
                        <Trash2 style={{ width: '12px', height: '12px' }} /> Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setSelectedMarketListing(liveMapItem);
                        }}
                        style={{ flex: 1, padding: '7px 6px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                      >
                        <Eye style={{ width: '12px', height: '12px' }} /> Manage
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* AVAILABLE NEARBY GIGS SHEET (Toggled by clicking GiGs icon in the bottom menu bar) */}
          {nearbyGigsDrawerOpen && activeTab === 'gigs' && !navigationActive && (
            <>
              {/* Subtle backdrop over map */}
              <div
                onClick={() => {
                  playClickSound();
                  setNearbyGigsDrawerOpen(false);
                }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: 'rgba(15, 23, 42, 0.38)',
                  backdropFilter: 'blur(3px)',
                  zIndex: 1440,
                  animation: 'fadeIn 0.2s ease-out'
                }}
              />

              {/* Full-Screen Smooth Slide-In Board (Seekers Feature Style) */}
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: '#f1f5f9',
                  zIndex: 1450,
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  animation: 'gigsBoardSmoothIn 0.28s cubic-bezier(0.16, 1, 0.3, 1)'
                }}
              >
                {/* Background Wallpaper & Blurred Tools */}
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 50%, #94a3b8 100%)', zIndex: 0, pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', top: '10%', left: '15%', filter: 'blur(8px)', opacity: 0.25, transform: 'rotate(-15deg)', zIndex: 1, pointerEvents: 'none' }}>
                  <Wrench style={{ width: '96px', height: '96px', color: '#0f172a' }} />
                </div>
                <div style={{ position: 'absolute', top: '50%', left: '75%', filter: 'blur(10px)', opacity: 0.25, transform: 'rotate(25deg)', zIndex: 1, pointerEvents: 'none' }}>
                  <Hammer style={{ width: '110px', height: '110px', color: '#0f172a' }} />
                </div>
                <div style={{ position: 'absolute', bottom: '10%', left: '20%', filter: 'blur(9px)', opacity: 0.25, transform: 'rotate(-30deg)', zIndex: 1, pointerEvents: 'none' }}>
                  <Compass style={{ width: '100px', height: '100px', color: '#0f172a' }} />
                </div>

                {/* FIXED TOP HEADER (Seekers Header Style) */}
                <div style={{ position: 'relative', zIndex: 10, width: '100%', padding: '16px 16px 12px 16px', backgroundColor: 'rgba(241, 245, 249, 0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', boxSizing: 'border-box', flexShrink: 0 }}>
                  <div style={{ maxWidth: '600px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box' }}>
                    
                    {/* Big Subscription Total Profit Balance at Top (Unboxed, no bubble or card) */}
                    <div style={{ textAlign: 'center', padding: '2px 0 0 0', background: 'transparent', border: 'none', boxShadow: 'none' }}>
                      <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: '2px' }}>
                        Subscription Total Profit
                      </div>
                      <div style={{ fontSize: '38px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
                        {formatCurrencyBalance(totalSubscriptionProfitBalance, activeCurrency)}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600, marginTop: '3px' }}>
                        {approvedReferralsCount > 0
                          ? `${approvedReferralsCount} active approved referral${approvedReferralsCount === 1 ? '' : 's'}`
                          : '0 approved referrals'}
                      </div>
                    </div>

                    {/* Search Bar */}
                    <div style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.98)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.08)', border: '1px solid #cbd5e1', boxSizing: 'border-box', width: '100%', gap: '8px' }}>
                      <Search style={{ width: '16px', height: '16px', color: '#64748b', flexShrink: 0 }} />
                      <input
                        type="text"
                        value={nearbyGigsSearchQuery}
                        onChange={(e) => setNearbyGigsSearchQuery(e.target.value)}
                        placeholder="Search gig trade, name, or location..."
                        style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000', minWidth: 0 }}
                      />
                      {nearbyGigsSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setNearbyGigsSearchQuery('')}
                          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                        >
                          <X style={{ width: '15px', height: '15px' }} />
                        </button>
                      )}
                    </div>

                    {/* Section Header + Miles Bubble & Add Gig Bubble */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                            Available Nearby GiGs ({availableNearbyGigs.length})
                          </h3>
                        </div>
                        <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                          {gigsShowAll || !userLatLng
                            ? `Showing all available live GiG posts`
                            : `Within ${nearbyMilesRadius} miles (+ your live GiGs)`}
                        </p>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, flexWrap: 'wrap' }}>
                        {allLiveGigEntries.length > availableNearbyGigs.length || gigsShowAll ? (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setGigsShowAll(prev => !prev);
                            }}
                            style={{
                              backgroundColor: gigsShowAll ? '#0f172a' : '#eff6ff',
                              color: gigsShowAll ? '#ffffff' : '#1d4ed8',
                              border: gigsShowAll ? '1px solid #0f172a' : '1px solid #bfdbfe',
                              borderRadius: '9999px',
                              padding: '6px 11px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            {gigsShowAll ? 'Nearby Only' : `All (${allLiveGigEntries.length})`}
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setGigsMilesOpen(prev => !prev);
                          }}
                          style={{
                            backgroundColor: gigsMilesOpen ? '#0f172a' : '#ffffff',
                            color: gigsMilesOpen ? '#ffffff' : '#1d4ed8',
                            border: gigsMilesOpen ? '1px solid #0f172a' : '1px solid #bfdbfe',
                            borderRadius: '9999px',
                            padding: '6px 12px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            boxShadow: '0 3px 10px rgba(15, 23, 42, 0.08)'
                          }}
                        >
                          <Compass style={{ width: '14px', height: '14px' }} />
                          {nearbyMilesRadius} mi
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleCreateService('gig');
                          }}
                          style={{
                            backgroundColor: '#2563eb',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '9999px',
                            padding: '6px 13px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)'
                          }}
                        >
                          <PlusCircle style={{ width: '14px', height: '14px' }} /> Post GiG
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setNearbyGigsDrawerOpen(false);
                          }}
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #cbd5e1',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            marginLeft: '4px'
                          }}
                          title="Close GiGs Board"
                        >
                          <X style={{ width: '16px', height: '16px' }} />
                        </button>
                      </div>
                    </div>

                    {/* Expandable Miles Radius Picker Panel */}
                    {gigsMilesOpen && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '7px 10px', boxShadow: '0 6px 16px rgba(15, 23, 42, 0.08)' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', marginRight: '2px' }}>
                          <Compass style={{ width: '13px', height: '13px', color: '#2563eb' }} />
                          Miles:
                        </span>
                        {[2, 5, 10, 25, 50].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleChangeNearbyMiles(m);
                            }}
                            style={{
                              border: nearbyMilesRadius === m ? '1px solid #2563eb' : '1px solid #e2e8f0',
                              backgroundColor: nearbyMilesRadius === m ? '#2563eb' : '#f8fafc',
                              color: nearbyMilesRadius === m ? '#ffffff' : '#334155',
                              borderRadius: '9999px',
                              padding: '3px 8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            {m} mi
                          </button>
                        ))}
                      </div>
                    )}

                  </div>
                </div>

                {/* Scrollable Nearby GiGs Cards List */}
                <div style={{ position: 'relative', zIndex: 2, flex: 1, overflowY: 'auto', padding: '12px 16px 96px 16px', boxSizing: 'border-box' }}>
                  <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', boxSizing: 'border-box' }}>
                  {availableNearbyGigs.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '28px 16px', color: '#64748b' }}>
                      <Briefcase style={{ width: '36px', height: '36px', color: '#94a3b8', margin: '0 auto 8px auto' }} />
                      <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>
                        No nearby gigs found
                      </h4>
                      <p style={{ fontSize: '12px', margin: '0 0 14px 0', lineHeight: 1.45 }}>
                        {nearbyGigsSearchQuery
                          ? 'No gigs match your search filter.'
                          : (allLiveGigEntries.length > 0 && !gigsShowAll
                            ? `No gigs within ${nearbyMilesRadius} miles, but there ${allLiveGigEntries.length === 1 ? 'is 1 live GiG' : `are ${allLiveGigEntries.length} live GiGs`} available farther away.`
                            : `No available gig posts found within ${nearbyMilesRadius} miles. Be the first to post a GiG in your area!`)}
                      </p>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {!nearbyGigsSearchQuery && allLiveGigEntries.length > 0 && !gigsShowAll && (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setGigsShowAll(true);
                            }}
                            style={{ padding: '8px 16px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <Globe style={{ width: '14px', height: '14px' }} /> Show All Live GiGs ({allLiveGigEntries.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleCreateService('gig');
                          }}
                          style={{ padding: '8px 16px', backgroundColor: '#000000', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <Plus style={{ width: '14px', height: '14px' }} /> Create a GiG Post
                        </button>
                      </div>
                    </div>
                  ) : (
                    availableNearbyGigs.map(({ service, distMiles }: { service: ServiceItem; distMiles: number | null }) => {
                      const activeUid = currentUid || auth.currentUser?.uid;
                      const isOwner = Boolean(service.userId && activeUid && service.userId === activeUid);
                      const hasApplied = appliedGigIds.includes(service.id);
                      const isApplying = applyingGigId === service.id;
                      const gigApplicants = isOwner ? incomingGigApplications.filter(a => a.serviceId === service.id) : [];
                      return (
                        <div
                          key={service.id}
                          onClick={() => {
                            playClickSound();
                            setSelectedServiceProfile(service);
                          }}
                          style={{
                            backgroundColor: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '16px',
                            padding: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                            cursor: 'pointer',
                            transition: 'border-color 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                              {(() => {
                                const isOwnSvc = Boolean(service.userId && service.userId === (currentUid || auth.currentUser?.uid));
                                const effectiveSvcLogo = (isOwnSvc && userProfile.selfieUrl) ? userProfile.selfieUrl : service.providerLogo;
                                const isSvcVerified = isOwnerVerifiedBadge(service.userId, service.providerVerified);
                                return (
                                  <div style={{ position: 'relative', width: '40px', height: '40px', flexShrink: 0 }}>
                                    {effectiveSvcLogo ? (
                                      <img
                                        src={effectiveSvcLogo}
                                        alt={service.name}
                                        style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover', border: '1px solid #e2e8f0', display: 'block' }}
                                      />
                                    ) : (
                                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#0f172a', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: 800 }}>
                                        {service.trade.slice(0, 1)}
                                      </div>
                                    )}
                                    {isSvcVerified && renderGreenVerifiedBadge(15, -3)}
                                  </div>
                                );
                              })()}
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {service.name}
                                  </span>
                                  <span style={{ fontSize: '10px', fontWeight: 700, backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '1px 6px', borderRadius: '6px' }}>
                                    GiG
                                  </span>
                                  <span style={{ fontSize: '10px', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#334155', padding: '1px 6px', borderRadius: '6px' }}>
                                    {service.trade}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', fontSize: '11px', color: '#64748b', flexWrap: 'wrap' }}>
                                  {service.budget && (
                                    <span style={{ color: '#0f172a', fontWeight: 800 }}>
                                      {activeCurrency.symbol}{service.budget}
                                    </span>
                                  )}
                                  {service.budget && <span>•</span>}
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#b45309', fontWeight: 700 }}>
                                    <Star style={{ width: '11px', height: '11px', fill: '#f59e0b', color: '#f59e0b' }} />
                                    {service.rating || '5.0'}
                                  </span>
                                  {distMiles !== null && (
                                    <>
                                      <span>•</span>
                                      <span style={{ color: '#059669', fontWeight: 700 }}>
                                        {distMiles.toFixed(1)} mi away
                                      </span>
                                    </>
                                  )}
                                  {isOwner && gigApplicants.length > 0 && (
                                    <>
                                      <span>•</span>
                                      <span style={{ color: '#2563eb', fontWeight: 700 }}>
                                        {gigApplicants.length} {gigApplicants.length === 1 ? 'applicant' : 'applicants'}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          {service.description && (
                            <p style={{ fontSize: '11.5px', color: '#475569', margin: 0, lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                              {service.description}
                            </p>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '6px', borderTop: '1px solid #f8fafc' }}>
                            <span style={{ fontSize: '11px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px' }}>
                              📍 {service.location}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleViewGigOnMap(service);
                                }}
                                style={{ padding: '6px 11px', backgroundColor: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                              >
                                <MapPin style={{ width: '12px', height: '12px', color: '#2563eb' }} />
                                <span>View on Map</span>
                              </button>
                              <button
                                type="button"
                                disabled={isOwner || hasApplied || isApplying}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playClickSound();
                                  handleApplyToGig(service);
                                }}
                                style={{
                                  padding: '6px 12px',
                                  backgroundColor: isOwner ? '#e2e8f0' : (hasApplied ? '#dcfce7' : '#2563eb'),
                                  color: isOwner ? '#64748b' : (hasApplied ? '#15803d' : '#ffffff'),
                                  border: 'none',
                                  borderRadius: '8px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: (isOwner || hasApplied || isApplying) ? 'not-allowed' : 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                {isApplying ? (
                                  <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
                                ) : (
                                  <CheckCircle2 style={{ width: '12px', height: '12px', color: isOwner ? '#94a3b8' : (hasApplied ? '#16a34a' : '#bfdbfe') }} />
                                )}
                                <span>{isOwner ? 'Your GiG' : (hasApplied ? 'Applied' : 'Apply')}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Seekers Tab - Fixed Search Header with Scrollable Cards Below & Hire / View Profile */}
        {activeTab === 'seekers' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', backgroundColor: '#f1f5f9', boxSizing: 'border-box', overflow: 'hidden' }}>
            {/* Background Wallpaper & Blurred Tools */}
            <div style={{ position: 'fixed', inset: 0, background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 50%, #94a3b8 100%)', zIndex: 0, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: '10%', left: '15%', filter: 'blur(8px)', opacity: 0.25, transform: 'rotate(-15deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Wrench style={{ width: '96px', height: '96px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '50%', left: '75%', filter: 'blur(10px)', opacity: 0.25, transform: 'rotate(25deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Hammer style={{ width: '110px', height: '110px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', bottom: '10%', left: '20%', filter: 'blur(9px)', opacity: 0.25, transform: 'rotate(-30deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Compass style={{ width: '100px', height: '100px', color: '#0f172a' }} />
            </div>

            {/* FIXED TOP HEADER */}
            <div style={{ position: 'relative', zIndex: 10, width: '100%', padding: '16px 16px 12px 16px', backgroundColor: 'rgba(241, 245, 249, 0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', boxSizing: 'border-box', flexShrink: 0 }}>
              <div style={{ maxWidth: '600px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box' }}>
                
                {/* Seekers Always Visible Fixed Search Bar */}
                <form onSubmit={handleSeekersSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.98)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.08)', border: '1px solid #cbd5e1', boxSizing: 'border-box', width: '100%' }}>
                  <input
                    type="text"
                    value={seekersQuery}
                    onChange={(e) => setSeekersQuery(e.target.value)}
                    placeholder="Search work trade, company, or location..."
                    style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000', minWidth: 0 }}
                  />
                  <button
                    type="submit"
                    onClick={() => playClickSound()}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                    title="Search Seekers"
                  >
                    <Search style={{ width: '18px', height: '18px' }} />
                  </button>
                </form>

                {/* Section Header + Miles Bubble & Add Service Bubble directly under Search Bar */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                        Nearby Services ({filteredServices.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setActiveFeatureInfo('seekers');
                        }}
                        style={{ width: '22px', height: '22px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                        title="About Seekers"
                        aria-label="About Seekers feature"
                      >
                        <Info style={{ width: '13px', height: '13px' }} />
                      </button>
                    </div>
                    <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                      {userLatLng
                        ? `Within ${nearbyMilesRadius} miles of your location`
                        : `Waiting for GPS (radius: ${nearbyMilesRadius} mi)`}
                    </p>
                  </div>

                  {/* Miles Bubble right next to Add Service Bubble under search bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setSeekersMilesOpen(prev => !prev);
                      }}
                      style={{
                        backgroundColor: seekersMilesOpen ? '#0f172a' : '#ffffff',
                        color: seekersMilesOpen ? '#ffffff' : '#1d4ed8',
                        border: seekersMilesOpen ? '1px solid #0f172a' : '1px solid #bfdbfe',
                        borderRadius: '9999px',
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        boxShadow: '0 3px 10px rgba(15, 23, 42, 0.08)',
                        flexShrink: 0
                      }}
                      title="Set distance radius in miles"
                    >
                      <Compass style={{ width: '14px', height: '14px' }} />
                      {nearbyMilesRadius} mi
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleCreateService('service');
                      }}
                      style={{
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '9999px',
                        padding: '6px 13px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)',
                        flexShrink: 0
                      }}
                    >
                      <PlusCircle style={{ width: '14px', height: '14px' }} /> Add Service
                    </button>
                  </div>
                </div>

                {/* Expandable Miles Radius Picker Panel (toggled from Miles Bubble) */}
                {seekersMilesOpen && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '7px 10px', boxShadow: '0 6px 16px rgba(15, 23, 42, 0.08)' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', marginRight: '2px' }}>
                      <Compass style={{ width: '13px', height: '13px', color: '#2563eb' }} />
                      Miles:
                    </span>
                    {[2, 5, 10, 25, 50].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleChangeNearbyMiles(m);
                        }}
                        style={{
                          border: nearbyMilesRadius === m ? '1px solid #2563eb' : '1px solid #e2e8f0',
                          backgroundColor: nearbyMilesRadius === m ? '#2563eb' : '#f8fafc',
                          color: nearbyMilesRadius === m ? '#ffffff' : '#334155',
                          borderRadius: '9999px',
                          padding: '3px 8px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {m} mi
                      </button>
                    ))}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' }}>
                      <input
                        type="number"
                        min={0.5}
                        max={500}
                        step="0.5"
                        value={customMilesInput}
                        onChange={(e) => {
                          setCustomMilesInput(e.target.value);
                          const parsed = parseFloat(e.target.value);
                          if (isFinite(parsed) && parsed >= 0.5) {
                            handleChangeNearbyMiles(parsed);
                          }
                        }}
                        aria-label="Custom miles radius"
                        style={{ width: '52px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px', fontWeight: 700, textAlign: 'center', color: '#0f172a', outline: 'none' }}
                      />
                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>mi</span>
                    </div>
                  </div>
                )}

              </div>
            </div>

            {/* SCROLLABLE COMPACT CONTACT LIST VIEW */}
            <div style={{ position: 'relative', zIndex: 2, flex: 1, overflowY: 'auto', padding: '12px 14px', boxSizing: 'border-box' }}>
              <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', boxSizing: 'border-box', paddingBottom: '32px' }}>
                {filteredServicesWithDistance.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '32px 24px', backgroundColor: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(12px)', borderRadius: '16px', color: '#64748b' }}>
                    <p style={{ fontWeight: 700, margin: '0 0 4px 0', color: '#0f172a' }}>No online services within {nearbyMilesRadius} miles</p>
                    <p style={{ fontSize: '12px', margin: '0 0 12px 0' }}>Only online services near your location appear here. Try increasing your miles radius or searching another trade.</p>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleChangeNearbyMiles(Math.min(500, nearbyMilesRadius * 2));
                      }}
                      style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '9999px', padding: '7px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Expand to {Math.min(500, nearbyMilesRadius * 2)} miles
                    </button>
                  </div>
                ) : (
                  filteredServicesWithDistance.map(({ service, distMiles }) => {
                    const isOwner = Boolean(service.userId && service.userId === (currentUid || auth.currentUser?.uid));
                    return (
                      <div
                        key={service.id}
                        onClick={() => {
                          playClickSound();
                          setSelectedServiceProfile(service);
                        }}
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.96)',
                          backdropFilter: 'blur(10px)',
                          borderRadius: '12px',
                          padding: '9px 12px',
                          border: '1px solid rgba(226, 232, 240, 0.95)',
                          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          boxSizing: 'border-box',
                          width: '100%',
                          cursor: 'pointer'
                        }}
                      >
                        {/* Left Avatar with Green Verification / Online Badge */}
                        <div style={{ position: 'relative', flexShrink: 0 }}>
                          {(() => {
                            const isOwnSeeker = Boolean(service.userId && service.userId === (currentUid || auth.currentUser?.uid));
                            const effectiveSeekerLogo = (isOwnSeeker && userProfile.selfieUrl) ? userProfile.selfieUrl : service.providerLogo;
                            const isSeekerVerified = isOwnerVerifiedBadge(service.userId, service.providerVerified);
                            return (
                              <>
                                {effectiveSeekerLogo ? (
                                  <img src={effectiveSeekerLogo} alt={service.name} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #2563eb', display: 'block' }} />
                                ) : (
                                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '13px' }}>
                                    {service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                                  </div>
                                )}
                                {isSeekerVerified
                                  ? renderGreenVerifiedBadge(16, -2)
                                  : <span style={{ position: 'absolute', bottom: 0, right: 0, width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#16a34a', border: '2px solid #ffffff' }} />}
                              </>
                            );
                          })()}
                        </div>

                        {/* Middle Compact Contact Info */}
                        <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                            <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {service.name}
                            </h4>
                            <span style={{ display: 'inline-block', backgroundColor: '#dbeafe', color: '#1d4ed8', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '9999px', flexShrink: 0 }}>
                              {service.trade}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: '11px', fontWeight: 700, color: '#b45309', flexShrink: 0 }}>
                              <Star style={{ width: '11px', height: '11px', fill: '#f59e0b', color: '#f59e0b' }} />
                              {service.rating}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#64748b', minWidth: 0 }}>
                            {distMiles !== null && (
                              <span style={{ backgroundColor: '#ecfdf5', color: '#047857', fontWeight: 700, fontSize: '10px', padding: '1px 6px', borderRadius: '9999px', flexShrink: 0 }}>
                                {distMiles.toFixed(1)} mi
                              </span>
                            )}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {service.contact} • {service.location}
                            </span>
                          </div>
                        </div>

                        {/* Right Compact Action Controls */}
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                handleToggleServiceOnline(service);
                              }}
                              title="Go Offline"
                              aria-label="Turn service offline"
                              style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                            >
                              <Power style={{ width: '13px', height: '13px' }} />
                            </button>
                          )}
                          {!isOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                handleHireService(service);
                              }}
                              style={{ backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '6px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Hire
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setSelectedServiceProfile(service);
                            }}
                            style={{ width: '28px', height: '28px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                            title="View Full Service Profile"
                          >
                            <Eye style={{ width: '14px', height: '14px' }} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}

        {/* Referrals Tab - Only Shows Referrals Who Joined Through User's Link */}
        {/* Referrals Tab - Shows Only Referrals Under Search Bar, Other Features in 3-Bar Phone Menu */}
        {activeTab === 'referrals' && (() => {
          const approvedReferrals = joinedReferrals.filter(r => r.status === 'approved');
          const pendingReferrals = joinedReferrals.filter(r => r.status === 'pending');
          const defaultProfit = getSubscriptionProfitPerReferral(activeCurrency);
          const perReferralProfit = customSubMonthlyFee > 0 ? customSubMonthlyFee : defaultProfit;
          const totalProfitBalance = approvedReferrals.length * perReferralProfit;

          return (
            <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', backgroundColor: '#f1f5f9', boxSizing: 'border-box', overflow: 'hidden' }}>
              {/* Background Wallpaper & Blurred Icons */}
              <div style={{ position: 'fixed', inset: 0, background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 50%, #94a3b8 100%)', zIndex: 0, pointerEvents: 'none' }} />
              <div style={{ position: 'absolute', top: '12%', left: '12%', filter: 'blur(8px)', opacity: 0.25, transform: 'rotate(-15deg)', zIndex: 1, pointerEvents: 'none' }}>
                <Share2 style={{ width: '96px', height: '96px', color: '#0f172a' }} />
              </div>
              <div style={{ position: 'absolute', top: '52%', left: '74%', filter: 'blur(10px)', opacity: 0.25, transform: 'rotate(20deg)', zIndex: 1, pointerEvents: 'none' }}>
                <ShieldCheck style={{ width: '104px', height: '104px', color: '#0f172a' }} />
              </div>
              <div style={{ position: 'absolute', bottom: '12%', left: '18%', filter: 'blur(9px)', opacity: 0.25, transform: 'rotate(-25deg)', zIndex: 1, pointerEvents: 'none' }}>
                <Award style={{ width: '96px', height: '96px', color: '#0f172a' }} />
              </div>

              {/* 4-DOT PHONE MAIN MENU IN THE CENTER OF THE APP */}
              {referralsMenuOpen && (
                <div
                  onClick={() => {
                    playClickSound();
                    setReferralsMenuOpen(false);
                  }}
                  style={{
                    position: 'fixed',
                    inset: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.7)',
                    backdropFilter: 'blur(8px)',
                    zIndex: 3500,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '16px',
                    boxSizing: 'border-box',
                    animation: 'fadeIn 0.2s ease-out'
                  }}
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      width: '100%',
                      maxWidth: '340px',
                      backgroundColor: '#ffffff',
                      maxHeight: '84vh',
                      borderRadius: '22px',
                      border: '1px solid #e5e7eb',
                      display: 'flex',
                      flexDirection: 'column',
                      boxShadow: '0 24px 50px rgba(15, 23, 42, 0.25)',
                      animation: 'bounceIn 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
                      boxSizing: 'border-box',
                      overflow: 'hidden'
                    }}
                  >
                    {/* Menu Header Bar */}
                    <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ffffff', color: '#000000', flexShrink: 0 }}>
                      {referralsPhoneSubView === 'grid' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <svg viewBox="0 0 24 24" style={{ width: '18px', height: '18px', fill: '#000000' }} aria-hidden="true">
                            <circle cx="7.5" cy="7.5" r="2.4" />
                            <circle cx="16.5" cy="7.5" r="2.4" />
                            <circle cx="7.5" cy="16.5" r="2.4" />
                            <circle cx="16.5" cy="16.5" r="2.4" />
                          </svg>
                          <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '13.5px', fontWeight: 700, color: '#000000' }}>
                            Features
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setReferralsPhoneSubView('grid');
                          }}
                          style={{ display: 'flex', alignItems: 'center', gap: '4px', background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '5px 10px', color: '#000000', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          <ChevronLeft style={{ width: '14px', height: '14px' }} />
                          Back
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setReferralsMenuOpen(false);
                        }}
                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: 'none', backgroundColor: '#f1f5f9', color: '#000000', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        title="Close menu"
                        aria-label="Close menu"
                      >
                        <X style={{ width: '15px', height: '15px' }} />
                      </button>
                    </div>

                    {/* Menu Content View */}
                    <div style={{ flex: 1, overflowY: 'auto', boxSizing: 'border-box', backgroundColor: '#ffffff' }}>
                      {referralsPhoneSubView === 'grid' ? (
                        /* ONLY ICON FEATURES WITH 2D BOLT-STYLE BLACK ICONS */
                        <div style={{ padding: '18px 14px 20px 14px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px 8px', justifyItems: 'center' }}>
                          {/* 1. Invite & Share */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setReferralsPhoneSubView('invite');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <path d="M8.5 11.1L15.4 7.3M8.5 12.9l6.9 3.8" stroke="#000000" strokeWidth="2.2" strokeLinecap="round" />
                                <circle cx="17.2" cy="6.2" r="3.1" fill="#000000" />
                                <circle cx="17.2" cy="17.8" r="3.1" fill="#000000" />
                                <circle cx="6.5" cy="12" r="3.4" fill="#000000" />
                                <circle cx="6.5" cy="12" r="1.2" fill="#ffffff" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Invite &amp; Share</span>
                          </button>

                          {/* 2. Total Profit */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setReferralsPhoneSubView('profit');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <rect x="3" y="6" width="18" height="13" rx="3" fill="#d4d4d8" />
                                <path d="M3 8.5C3 7.1 4.1 6 5.5 6H19c1.1 0 2 .9 2 2v1.5H3V8.5z" fill="#000000" />
                                <rect x="13.5" y="10.8" width="8" height="5" rx="1.6" fill="#000000" />
                                <circle cx="16.2" cy="13.3" r="1.1" fill="#ffffff" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Total Profit</span>
                          </button>

                          {/* 3. Referrals */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setReferralsMenuOpen(false);
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9', position: 'relative' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <circle cx="16.5" cy="8.5" r="3" fill="#3f3f46" />
                                <path d="M14.2 18.5c.3-2.5 2-4.2 4.3-4.2 1.8 0 3.2 1 3.5 3.1.1.6-.4 1.1-1 1.1h-6.8z" fill="#3f3f46" />
                                <circle cx="9.2" cy="8" r="3.4" fill="#000000" />
                                <path d="M3 18.2c.2-3.1 2.7-5.1 6.2-5.1s6 2 6.2 5.1c0 .7-.5 1.3-1.2 1.3H4.2c-.7 0-1.2-.6-1.2-1.3z" fill="#000000" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Referrals ({joinedReferrals.length})</span>
                          </button>

                          {/* 4. My Standing */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setReferralsPhoneSubView('standing');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <path d="M12 2.8l7.5 3v5.4c0 4.8-3.2 8.7-7.5 10-4.3-1.3-7.5-5.2-7.5-10V5.8l7.5-3z" fill="#d4d4d8" />
                                <path d="M12 2.8v18.4c-4.3-1.3-7.5-5.2-7.5-10V5.8l7.5-3z" fill="#000000" />
                                <path d="M9 12.2l2 2 4-4.2" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>My Standing</span>
                          </button>

                          {/* 5. Safety & Trust */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setReferralsPhoneSubView('safety');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <path d="M8.5 13.5L7 21l5-2.4L17 21l-1.5-7.5H8.5z" fill="#d4d4d8" />
                                <circle cx="12" cy="9.2" r="6" fill="#000000" />
                                <path d="M12 5.8l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3 1-2.1z" fill="#ffffff" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Safety &amp; Trust</span>
                          </button>

                          {/* 6. Set Sub Fee */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setTempFeeInput(String(perReferralProfit));
                              setSubscriptionFeeModalOpen(true);
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <circle cx="14.5" cy="9.5" r="5.5" fill="#d4d4d8" />
                                <circle cx="9.5" cy="14" r="5.8" fill="#000000" />
                                <circle cx="9.5" cy="14" r="2.2" fill="#ffffff" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Set Sub Fee</span>
                          </button>

                          {/* 7. Trial Days */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setTempTrialDaysInput(String(referralTrialDays));
                              setTrialDaysSavedFeedback(false);
                              setReferralsPhoneSubView('trial');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" fill="#d4d4d8" />
                                <path d="M4 8c0-1.4 1.1-2.5 2.5-2.5h11C18.9 5.5 20 6.6 20 8v2H4V8z" fill="#000000" />
                                <rect x="7.5" y="3.5" width="2.2" height="3.8" rx="1" fill="#000000" />
                                <rect x="14.3" y="3.5" width="2.2" height="3.8" rx="1" fill="#000000" />
                                <rect x="8.5" y="12.5" width="7" height="4.2" rx="1" fill="#000000" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Trial ({referralTrialDays}d)</span>
                          </button>

                          {/* 8. Bank Details */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setBankForm({ ...bankTransferDetails });
                              setBankSavedFeedback(false);
                              setReferralsPhoneSubView('bank');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <path d="M12 3.5L3.5 8.2v1.6h17V8.2L12 3.5z" fill="#000000" />
                                <rect x="5.5" y="10.5" width="2.5" height="6.8" fill="#d4d4d8" />
                                <rect x="10.75" y="10.5" width="2.5" height="6.8" fill="#3f3f46" />
                                <rect x="16" y="10.5" width="2.5" height="6.8" fill="#d4d4d8" />
                                <rect x="3.5" y="18" width="17" height="2.4" rx="1" fill="#000000" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Bank Details</span>
                          </button>

                          {/* 9. Copy Link */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleCopyInviteLink();
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              {copiedInviteLink ? (
                                <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                  <circle cx="12" cy="12" r="9" fill="#000000" />
                                  <path d="M8 12.2l2.6 2.7 5.4-5.6" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                                </svg>
                              ) : (
                                <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                  <rect x="4.5" y="4.5" width="10.5" height="12" rx="2.2" fill="#d4d4d8" />
                                  <rect x="9" y="7.5" width="10.5" height="12" rx="2.2" fill="#000000" />
                                  <path d="M11.8 11.5h5M11.8 14.5h3.4" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
                                </svg>
                              )}
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>{copiedInviteLink ? 'Copied!' : 'Copy Link'}</span>
                          </button>

                          {/* 10. Quick Share */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleNativeShareInviteLink();
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <rect x="3.5" y="9" width="10.5" height="6" rx="3" fill="none" stroke="#d4d4d8" strokeWidth="2.6" />
                                <rect x="10" y="9" width="10.5" height="6" rx="3" fill="none" stroke="#000000" strokeWidth="2.6" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Quick Share</span>
                          </button>

                          {/* 11. About App */}
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setActiveFeatureInfo('referrals');
                            }}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                                <circle cx="12" cy="12" r="9.5" fill="#d4d4d8" />
                                <circle cx="12" cy="12" r="7.2" fill="#000000" />
                                <circle cx="12" cy="8.4" r="1.15" fill="#ffffff" />
                                <rect x="11" y="10.8" width="2" height="5.2" rx="1" fill="#ffffff" />
                              </svg>
                            </div>
                            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>About App</span>
                          </button>
                        </div>
                      ) : referralsPhoneSubView === 'invite' ? (
                        /* INVITE LINK & SOCIAL SHARING SUB-VIEW (INSIDE PHONE MENU - COMPACT) */
                        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#fae8ff', color: '#a21caf', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Share2 style={{ width: '14px', height: '14px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Invite Link &amp; Sharing</h3>
                              <p style={{ fontSize: '10px', color: '#6d28d9', margin: 0 }}>Build your network with your unique link</p>
                            </div>
                          </div>

                          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '10px', border: '1px solid #ddd6fe', boxShadow: '0 2px 8px rgba(124, 58, 237, 0.06)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ fontSize: '9px', fontWeight: 800, color: '#6d28d9', textTransform: 'uppercase' }}>Your Personal Invite Link</div>
                            <div style={{ fontSize: '11px', color: '#334155', backgroundColor: '#f8fafc', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {referralLinkHidden ? '••••••••••••••••••••••••••••••••' : userReferralInviteUrl}
                            </div>
                            <div style={{ display: 'flex', gap: '5px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  setReferralLinkHidden(h => {
                                    const next = !h;
                                    localStorage.setItem('osm_ref_link_hidden', String(next));
                                    return next;
                                  });
                                }}
                                style={{ backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '6px 8px', fontSize: '10px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                              >
                                {referralLinkHidden ? <Eye style={{ width: '12px', height: '12px' }} /> : <EyeOff style={{ width: '12px', height: '12px' }} />}
                                {referralLinkHidden ? 'Reveal' : 'Hide'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  handleCopyInviteLink();
                                }}
                                style={{ flex: 1, backgroundColor: copiedInviteLink ? '#059669' : '#7c3aed', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '6px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                              >
                                {copiedInviteLink ? <><Check style={{ width: '12px', height: '12px' }} /> Copied</> : <><Copy style={{ width: '12px', height: '12px' }} /> Copy Link</>}
                              </button>
                            </div>
                          </div>

                          {/* Social Media Sharing Channels (Compact) */}
                          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '10px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>1-Tap Social Share Channels:</div>
                            {(() => {
                              const encodedUrl = encodeURIComponent(userReferralInviteUrl);
                              const shareText = encodeURIComponent('Join my trusted network and verify your account via my referral link:');
                              const socialLinks = [
                                { name: 'WhatsApp', href: `https://wa.me/?text=${shareText}%20${encodedUrl}`, bg: '#25D366' },
                                { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, bg: '#1877F2' },
                                { name: 'X', href: `https://twitter.com/intent/tweet?text=${shareText}&url=${encodedUrl}`, bg: '#0f172a' },
                                { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, bg: '#0A66C2' },
                                { name: 'Telegram', href: `https://t.me/share/url?url=${encodedUrl}&text=${shareText}`, bg: '#26A5E4' },
                                { name: 'Email', href: `mailto:?subject=${encodeURIComponent('Join my network')}&body=${shareText}%20${encodedUrl}`, bg: '#64748b' }
                              ];
                              return (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                                  {socialLinks.map((s) => (
                                    <a
                                      key={s.name}
                                      href={s.href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => playClickSound()}
                                      style={{ backgroundColor: s.bg, color: '#ffffff', borderRadius: '8px', padding: '6px 4px', textAlign: 'center', fontSize: '9.5px', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    >
                                      {s.name}
                                    </a>
                                  ))}
                                </div>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                handleNativeShareInviteLink();
                              }}
                              style={{ width: '100%', backgroundColor: '#ede9fe', color: '#6d28d9', border: '1px solid #ddd6fe', borderRadius: '8px', padding: '7px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                            >
                              <Share2 style={{ width: '13px', height: '13px' }} /> Open System Share Menu
                            </button>
                          </div>
                        </div>
                      ) : referralsPhoneSubView === 'profit' ? (
                        /* SUBSCRIPTION PROFIT & FEE SUB-VIEW (INSIDE PHONE MENU - COMPACT) */
                        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Wallet style={{ width: '14px', height: '14px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Subscription Total Profit</h3>
                              <p style={{ fontSize: '10px', color: '#059669', margin: 0 }}>Manage earnings &amp; monthly subscription fee</p>
                            </div>
                          </div>

                          <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #312e81 58%, #047857 100%)', color: '#ffffff', borderRadius: '14px', padding: '14px 16px', boxShadow: '0 8px 20px rgba(15, 23, 42, 0.18)', border: '1px solid rgba(255,255,255,0.16)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div>
                                <div style={{ fontSize: '9px', fontWeight: 800, color: '#c4b5fd', textTransform: 'uppercase' }}>Current Balance</div>
                                <div style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff', marginTop: '1px' }}>
                                  {formatCurrencyBalance(totalProfitBalance, activeCurrency)}
                                </div>
                              </div>
                              <span style={{ fontSize: '10px', fontWeight: 800, backgroundColor: 'rgba(255,255,255,0.2)', padding: '3px 8px', borderRadius: '9999px' }}>
                                {activeCurrency.code}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: '8px', fontSize: '10px', color: '#e2e8f0' }}>
                              <span>Rate: <strong style={{ color: '#a7f3d0' }}>+{formatCurrencyBalance(perReferralProfit, activeCurrency)}</strong>/sub</span>
                              <span>Approved: <strong style={{ color: '#6ee7b7' }}>{approvedReferrals.length}</strong></span>
                            </div>
                          </div>

                          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '10px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>Annual Profit Projections:</div>
                            <div style={{ backgroundColor: '#f0fdf4', padding: '8px 10px', borderRadius: '8px', border: '1px solid #bbf7d0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#166534' }}>12-Mo Projected</span>
                              <strong style={{ fontSize: '12px', color: '#15803d' }}>
                                {formatCurrencyBalance(totalProfitBalance * 12, activeCurrency)}/yr
                              </strong>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setTempFeeInput(String(perReferralProfit));
                                setSubscriptionFeeModalOpen(true);
                              }}
                              style={{ width: '100%', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '8px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                            >
                              <Coins style={{ width: '13px', height: '13px' }} /> Customize Monthly Sub Fee
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setTempTrialDaysInput(String(referralTrialDays));
                                setTrialDaysSavedFeedback(false);
                                setReferralsPhoneSubView('trial');
                              }}
                              style={{ width: '100%', backgroundColor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', borderRadius: '8px', padding: '7px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                            >
                              <Calendar style={{ width: '13px', height: '13px' }} /> Referral Trial Days: {referralTrialDays}d
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setBankForm({ ...bankTransferDetails });
                                setBankSavedFeedback(false);
                                setReferralsPhoneSubView('bank');
                              }}
                              style={{ width: '100%', backgroundColor: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', borderRadius: '8px', padding: '7px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                            >
                              <Landmark style={{ width: '13px', height: '13px' }} /> {bankTransferDetails.accountNumber ? 'Update Bank Transfer Details' : 'Set Bank Transfer Details'}
                            </button>
                          </div>
                        </div>
                      ) : referralsPhoneSubView === 'trial' ? (
                        /* REFERRAL TRIAL DAYS SUB-VIEW (INSIDE 3-DOT MENU - COMPACT) */
                        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#ffedd5', color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Calendar style={{ width: '14px', height: '14px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Referral Trial Days</h3>
                              <p style={{ fontSize: '10px', color: '#ea580c', margin: 0 }}>Set free trial length for joined referrals</p>
                            </div>
                          </div>

                          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #fed7aa', boxShadow: '0 2px 8px rgba(234, 88, 12, 0.08)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#475569' }}>Active Trial Duration</span>
                              <span style={{ fontSize: '11px', fontWeight: 800, backgroundColor: '#ffedd5', color: '#c2410c', padding: '2px 8px', borderRadius: '9999px' }}>
                                {referralTrialDays} Day{referralTrialDays === 1 ? '' : 's'}
                              </span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                              {[0, 7, 14, 30, 60, 90].map((d) => {
                                const isActivePreset = Number(tempTrialDaysInput) === d;
                                return (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() => {
                                      playClickSound();
                                      setTempTrialDaysInput(String(d));
                                      setTrialDaysSavedFeedback(false);
                                    }}
                                    style={{
                                      padding: '6px 4px',
                                      borderRadius: '8px',
                                      border: isActivePreset ? '1.5px solid #ea580c' : '1px solid #cbd5e1',
                                      backgroundColor: isActivePreset ? '#fff7ed' : '#f8fafc',
                                      color: isActivePreset ? '#c2410c' : '#334155',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    {d === 0 ? '0d (None)' : `${d} Days`}
                                  </button>
                                );
                              })}
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                                Custom Trial Days (0 – 365)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={365}
                                step={1}
                                value={tempTrialDaysInput}
                                onChange={(e) => {
                                  setTempTrialDaysInput(e.target.value);
                                  setTrialDaysSavedFeedback(false);
                                }}
                                placeholder="e.g. 30"
                                style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: 700, color: '#0f172a', backgroundColor: '#f8fafc', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            {trialDaysSavedFeedback && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', backgroundColor: '#dcfce7', color: '#15803d', borderRadius: '8px', padding: '6px 8px', fontSize: '10.5px', fontWeight: 700 }}>
                                <CheckCircle2 style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                                Trial updated to {referralTrialDays} day{referralTrialDays === 1 ? '' : 's'}!
                              </div>
                            )}

                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  setReferralTrialDays(30);
                                  setTempTrialDaysInput('30');
                                  localStorage.removeItem('osm_referral_trial_days');
                                  setTrialDaysSavedFeedback(true);
                                }}
                                style={{ flex: 1, padding: '7px 8px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Reset (30d)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  const parsed = parseInt(tempTrialDaysInput, 10);
                                  if (!isNaN(parsed) && parsed >= 0 && parsed <= 365) {
                                    setReferralTrialDays(parsed);
                                    setTempTrialDaysInput(String(parsed));
                                    localStorage.setItem('osm_referral_trial_days', String(parsed));
                                    setTrialDaysSavedFeedback(true);
                                  }
                                }}
                                style={{ flex: 1.4, padding: '7px 8px', backgroundColor: '#ea580c', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Save Trial Days
                              </button>
                            </div>
                          </div>

                          <p style={{ fontSize: '10px', color: '#64748b', margin: 0, lineHeight: 1.4 }}>
                            All referral cards under the search bar automatically calculate remaining trial time using this setting.
                          </p>
                        </div>
                      ) : referralsPhoneSubView === 'bank' ? (
                        /* BANK TRANSFER DETAILS SUB-VIEW (INSIDE 3-DOT MENU - COMPACT) */
                        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#ccfbf1', color: '#0f766e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Landmark style={{ width: '14px', height: '14px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Bank Transfer Details</h3>
                              <p style={{ fontSize: '10px', color: '#0f766e', margin: 0 }}>Receive referral subscription payments</p>
                            </div>
                          </div>

                          <form onSubmit={handleSaveBankTransferDetails} style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #99f6e4', boxShadow: '0 2px 8px rgba(15, 118, 110, 0.08)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div>
                              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>Bank Name *</label>
                              <input
                                type="text"
                                required
                                maxLength={128}
                                value={bankForm.bankName}
                                onChange={(e) => {
                                  setBankForm(prev => ({ ...prev, bankName: e.target.value }));
                                  setBankSavedFeedback(false);
                                }}
                                placeholder="e.g. FNB, Chase, Barclays"
                                style={{ width: '100%', padding: '7px 9px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', color: '#0f172a', backgroundColor: '#f8fafc', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>Account Holder Name *</label>
                              <input
                                type="text"
                                required
                                maxLength={128}
                                value={bankForm.accountHolder}
                                onChange={(e) => {
                                  setBankForm(prev => ({ ...prev, accountHolder: e.target.value }));
                                  setBankSavedFeedback(false);
                                }}
                                placeholder="Full name on bank account"
                                style={{ width: '100%', padding: '7px 9px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', color: '#0f172a', backgroundColor: '#f8fafc', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>Account Number / IBAN *</label>
                              <input
                                type="text"
                                required
                                maxLength={64}
                                value={bankForm.accountNumber}
                                onChange={(e) => {
                                  setBankForm(prev => ({ ...prev, accountNumber: e.target.value }));
                                  setBankSavedFeedback(false);
                                }}
                                placeholder="e.g. 62001234567 or IBAN"
                                style={{ width: '100%', padding: '7px 9px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 700, color: '#0f172a', backgroundColor: '#f8fafc', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>Branch / Sort / Routing / SWIFT</label>
                              <input
                                type="text"
                                maxLength={64}
                                value={bankForm.routingOrBranchCode}
                                onChange={(e) => {
                                  setBankForm(prev => ({ ...prev, routingOrBranchCode: e.target.value }));
                                  setBankSavedFeedback(false);
                                }}
                                placeholder="Optional branch, sort or SWIFT code"
                                style={{ width: '100%', padding: '7px 9px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', color: '#0f172a', backgroundColor: '#f8fafc', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>Payment Reference / Note</label>
                              <input
                                type="text"
                                maxLength={200}
                                value={bankForm.paymentReference}
                                onChange={(e) => {
                                  setBankForm(prev => ({ ...prev, paymentReference: e.target.value }));
                                  setBankSavedFeedback(false);
                                }}
                                placeholder="e.g. Use your name + email"
                                style={{ width: '100%', padding: '7px 9px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', color: '#0f172a', backgroundColor: '#f8fafc', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            {bankSavedFeedback && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', backgroundColor: '#dcfce7', color: '#15803d', borderRadius: '8px', padding: '6px 8px', fontSize: '10.5px', fontWeight: 700 }}>
                                <CheckCircle2 style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                                Bank transfer details saved!
                              </div>
                            )}

                            <button
                              type="submit"
                              disabled={isSavingBankDetails}
                              onClick={() => playClickSound()}
                              style={{ width: '100%', padding: '8px 10px', backgroundColor: '#0f766e', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                            >
                              {isSavingBankDetails ? <Loader2 style={{ width: '13px', height: '13px', animation: 'spin 1s linear infinite' }} /> : <CheckCircle2 style={{ width: '13px', height: '13px' }} />}
                              Save Bank Details
                            </button>
                          </form>

                          {bankTransferDetails.accountNumber && (
                            <div style={{ backgroundColor: '#f0fdfa', borderRadius: '12px', padding: '10px', border: '1px solid #99f6e4', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '10px', fontWeight: 800, color: '#0f766e', textTransform: 'uppercase' }}>Saved Payout Account</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    handleCopyBankDetails(bankTransferDetails);
                                  }}
                                  style={{ backgroundColor: copiedBankDetails ? '#059669' : '#ffffff', color: copiedBankDetails ? '#ffffff' : '#0f766e', border: '1px solid #99f6e4', borderRadius: '6px', padding: '3px 7px', fontSize: '9.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                >
                                  {copiedBankDetails ? <Check style={{ width: '10px', height: '10px' }} /> : <Copy style={{ width: '10px', height: '10px' }} />}
                                  {copiedBankDetails ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#0f172a', lineHeight: 1.4 }}>
                                <div><strong>{bankTransferDetails.bankName}</strong> • {bankTransferDetails.accountHolder}</div>
                                <div>Acc: <strong>{bankTransferDetails.accountNumber}</strong></div>
                                {bankTransferDetails.routingOrBranchCode && <div>Code: {bankTransferDetails.routingOrBranchCode}</div>}
                                {bankTransferDetails.paymentReference && <div>Ref: {bankTransferDetails.paymentReference}</div>}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : referralsPhoneSubView === 'standing' ? (
                        /* MY STANDING SUB-VIEW (INSIDE PHONE MENU - COMPACT) */
                        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <ShieldCheck style={{ width: '14px', height: '14px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>My Referral Standing</h3>
                              <p style={{ fontSize: '10px', color: '#b45309', margin: 0 }}>Your authenticity and security profile</p>
                            </div>
                          </div>

                          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #fef08a', background: 'linear-gradient(135deg, #ffffff 0%, #fefce8 100%)', boxShadow: '0 2px 8px rgba(234, 179, 8, 0.06)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>Account Standing</span>
                              <span style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '10px', fontWeight: 800, padding: '2px 7px', borderRadius: '9999px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <CheckCircle2 style={{ width: '11px', height: '11px' }} /> Verified Member
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#475569' }}>
                              <strong>Referrer:</strong> {userProfile?.referredBy ? userProfile.referredBy : 'Direct Platform Registration'}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '6px', borderTop: '1px solid #fef08a', fontSize: '10px', color: '#475569' }}>
                              <div>Face Selfie: <strong style={{ color: userProfile?.selfieUrl ? '#059669' : '#dc2626' }}>{userProfile?.selfieUrl ? 'Uploaded & Verified' : 'None'}</strong></div>
                              <div>ID Document: <strong style={{ color: userProfile?.idDocumentUploaded ? '#059669' : '#dc2626' }}>{userProfile?.idDocumentUploaded ? 'Uploaded & Protected' : 'Pending'}</strong></div>
                              <div>Protection: <strong style={{ color: userProfile?.isLocked ? '#dc2626' : '#059669' }}>{userProfile?.isLocked ? 'Frozen' : 'Active & Safe'}</strong></div>
                            </div>
                          </div>

                          {userProfile?.referredBy && (
                            <div style={{ backgroundColor: '#f0fdfa', borderRadius: '12px', padding: '10px', border: '1px solid #99f6e4', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#0f766e', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Landmark style={{ width: '12px', height: '12px' }} /> Subscription Bank Transfer
                                </span>
                                {referrerBankDetails?.accountNumber && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playClickSound();
                                      handleCopyBankDetails(referrerBankDetails);
                                    }}
                                    style={{ backgroundColor: copiedBankDetails ? '#059669' : '#ffffff', color: copiedBankDetails ? '#ffffff' : '#0f766e', border: '1px solid #99f6e4', borderRadius: '6px', padding: '2px 7px', fontSize: '9.5px', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    {copiedBankDetails ? 'Copied' : 'Copy'}
                                  </button>
                                )}
                              </div>
                              {isLoadingReferrerBank ? (
                                <div style={{ fontSize: '10px', color: '#64748b' }}>Loading referrer bank details...</div>
                              ) : referrerBankDetails?.accountNumber ? (
                                <div style={{ fontSize: '10px', color: '#0f172a', lineHeight: 1.45 }}>
                                  <div>Bank: <strong>{referrerBankDetails.bankName}</strong></div>
                                  <div>Account Name: <strong>{referrerBankDetails.accountHolder}</strong></div>
                                  <div>Account / IBAN: <strong>{referrerBankDetails.accountNumber}</strong></div>
                                  {referrerBankDetails.routingOrBranchCode && <div>Code: <strong>{referrerBankDetails.routingOrBranchCode}</strong></div>}
                                  {referrerBankDetails.paymentReference && <div>Ref: <strong>{referrerBankDetails.paymentReference}</strong></div>}
                                </div>
                              ) : (
                                <div style={{ fontSize: '10px', color: '#64748b' }}>Your referrer has not added bank transfer details yet.</div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* SAFETY & TRUST SUB-VIEW (INSIDE PHONE MENU - COMPACT) */
                        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#ede9fe', color: '#6d28d9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Award style={{ width: '14px', height: '14px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Safety &amp; Trust Policies</h3>
                              <p style={{ fontSize: '10px', color: '#6d28d9', margin: 0 }}>100% Self-Funded Platform Guarantee</p>
                            </div>
                          </div>

                          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <h4 style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                              Self-Funded, Safe &amp; Trusted Network
                            </h4>
                            <p style={{ fontSize: '10px', color: '#475569', margin: 0, lineHeight: 1.45 }}>
                              NewGiGs is an independently developed, self-funded community network. We operate without predatory venture capital, never sell your data, and do not take platform commission fees from your referral subscription earnings.
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '6px', borderTop: '1px solid #f1f5f9', fontSize: '9.5px', color: '#64748b' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <Check style={{ width: '12px', height: '12px', color: '#059669', flexShrink: 0 }} />
                                <span>Government ID &amp; selfies are solely visible to your direct verified referrer.</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <Check style={{ width: '12px', height: '12px', color: '#059669', flexShrink: 0 }} />
                                <span>Zero subscription cuts or hidden fees taken from your monthly earnings.</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <Check style={{ width: '12px', height: '12px', color: '#059669', flexShrink: 0 }} />
                                <span>Direct referrer freeze and unfreeze protection keeps the network genuine.</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <Clock style={{ width: '12px', height: '12px', color: '#b45309', flexShrink: 0 }} />
                                <span>24h referral response rule (+5h warning grace; 3 warnings freeze account).</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Phone Menu Drawer Footer (Compact) */}
                    <div style={{ padding: '10px 14px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10px', color: '#059669', fontWeight: 700 }}>
                        <ShieldCheck style={{ width: '13px', height: '13px' }} />
                        Safe &amp; Trusted Platform
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setReferralsMenuOpen(false);
                        }}
                        style={{ padding: '5px 12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', fontSize: '10px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* FIXED TOP HEADER WITH 3-BAR MENU BUTTON & SEARCH BAR */}
              <div style={{ position: 'relative', zIndex: 10, width: '100%', padding: '14px 16px 12px 16px', backgroundColor: 'rgba(241, 245, 249, 0.94)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', boxSizing: 'border-box', flexShrink: 0 }}>
                <div style={{ maxWidth: '600px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '10px', boxSizing: 'border-box' }}>
                  {/* Top Row: 3-Bar Menu + Search Input + Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setReferralsPhoneSubView('grid');
                        setReferralsMenuOpen(true);
                      }}
                      aria-label="Open Referrals Phone Main Menu"
                      title="Open Features Menu"
                      style={{
                        width: '32px',
                        height: '40px',
                        borderRadius: '0px',
                        backgroundColor: 'transparent',
                        color: '#4c1d95',
                        border: 'none',
                        boxShadow: 'none',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                        transition: 'opacity 0.15s ease'
                      }}
                    >
                      <MoreVertical style={{ width: '22px', height: '22px' }} />
                    </button>

                    <form onSubmit={handleReferralsSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.98)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.08)', border: '1px solid #cbd5e1', boxSizing: 'border-box', flex: 1, minWidth: 0 }}>
                      <input
                        type="text"
                        value={referralsQuery}
                        onChange={(e) => setReferralsQuery(e.target.value)}
                        placeholder="Search referrals who joined via your link..."
                        style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000', minWidth: 0 }}
                      />
                      <button
                        type="submit"
                        disabled={isSearchingReferrals}
                        onClick={() => playClickSound()}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                        title="Search Referrals"
                      >
                        {isSearchingReferrals ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : <Search style={{ width: '18px', height: '18px' }} />}
                      </button>
                    </form>

                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setActiveFeatureInfo('referrals');
                      }}
                      style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#ede9fe', color: '#6d28d9', border: '1px solid #ddd6fe', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flexShrink: 0 }}
                      title="About Referrals"
                      aria-label="About Referrals feature"
                    >
                      <Info style={{ width: '18px', height: '18px' }} />
                    </button>
                  </div>

                  {/* DIRECTLY UNDER SEARCH BAR: SHOW ONLY REFERRALS HEADER & STATUS FILTERS */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Users style={{ width: '15px', height: '15px', color: '#2563eb' }} />
                      <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                        {isMainAdmin ? `All Link Referrals (${filteredJoinedReferrals.length})` : `Referrals (${filteredJoinedReferrals.length})`}
                      </h3>
                    </div>

                    <div style={{ display: 'flex', backgroundColor: '#e2e8f0', borderRadius: '10px', padding: '3px', gap: '3px', flexWrap: 'wrap' }}>
                      {(isMainAdmin
                        ? (['all', 'escalated', 'pending', 'approved', 'rejected', 'frozen'] as const)
                        : (['all', 'pending', 'approved', 'rejected', 'frozen'] as const)
                      ).map((statusKey) => (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setReferralStatusFilter(statusKey);
                          }}
                          style={{
                            border: 'none',
                            borderRadius: '8px',
                            padding: '4px 9px',
                            fontSize: '11px',
                            fontWeight: referralStatusFilter === statusKey ? 700 : 600,
                            backgroundColor: referralStatusFilter === statusKey ? '#ffffff' : 'transparent',
                            color: referralStatusFilter === statusKey ? '#0f172a' : '#475569',
                            cursor: 'pointer',
                            textTransform: 'capitalize',
                            boxShadow: referralStatusFilter === statusKey ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {statusKey}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* SCROLLABLE VIEW: SHOW ONLY REFERRALS UNDER SEARCH BAR */}
              <div style={{ position: 'relative', zIndex: 2, flex: 1, overflowY: 'auto', padding: '16px', boxSizing: 'border-box' }}>
                <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', boxSizing: 'border-box', paddingBottom: '32px' }}>
                  {currentUid && isMainAdmin && (
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <ShieldCheck style={{ width: '17px', height: '17px', color: '#059669' }} />
                          <span style={{ fontFamily: "'Outfit', sans-serif", fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                            Main Account Hub · {MAIN_ADMIN_DISPLAY_EMAIL}
                          </span>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', paddingTop: '8px', borderTop: '1px solid #f1f5f9', fontVariantNumeric: 'tabular-nums' }}>
                        <div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>Total Link Referrals</div>
                          <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>{joinedReferrals.length}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>In 5h Warning</div>
                          <div style={{ fontSize: '16px', fontWeight: 800, color: '#b45309' }}>
                            {joinedReferrals.filter(r => {
                              if (r.status !== 'pending' || r.routedToMainAdmin || !r.createdAt) return false;
                              const elapsed = nowTickMs - new Date(r.createdAt).getTime();
                              return elapsed >= REFERRAL_RESPONSE_WINDOW_MS && elapsed < REFERRAL_RESPONSE_WINDOW_MS + REFERRAL_WARNING_GRACE_MS;
                            }).length}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>Escalated to Admin</div>
                          <div style={{ fontSize: '16px', fontWeight: 800, color: '#059669' }}>
                            {joinedReferrals.filter(r => Boolean(r.routedToMainAdmin)).length}
                          </div>
                        </div>
                      </div>
                      {frozenUsersList.length > 0 && (
                        <div style={{ paddingTop: '10px', borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#b91c1c' }}>
                            Frozen Accounts ({frozenUsersList.length}) · 3 Warnings Reached
                          </div>
                          {frozenUsersList.map((fu) => (
                            <div key={fu.uid} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '8px 10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {fu.name || fu.surname ? `${fu.name} ${fu.surname}`.trim() : fu.email}
                                </div>
                                <div style={{ fontSize: '10.5px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {fu.email} · {fu.warningCount || 3}/3 Warnings
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isUnfreezingUserUid === fu.uid}
                                onClick={() => {
                                  playClickSound();
                                  handleMainAdminUnfreezeUser(fu.uid);
                                }}
                                style={{ padding: '6px 10px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}
                              >
                                {isUnfreezingUserUid === fu.uid ? 'Unfreezing...' : 'Unfreeze'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {currentUid && !isMainAdmin && ((userProfile.warningCount || 0) > 0 || joinedReferrals.some(r => r.status === 'pending' && r.createdAt && (nowTickMs - new Date(r.createdAt).getTime() >= REFERRAL_RESPONSE_WINDOW_MS))) && (
                    <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '14px', padding: '12px 14px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                        <AlertCircle style={{ width: '17px', height: '17px', color: '#b45309', flexShrink: 0, marginTop: '1px' }} />
                        <div style={{ fontSize: '12px', color: '#78350f', lineHeight: 1.45 }}>
                          <strong style={{ color: '#92400e' }}>Response Warning ({userProfile.warningCount || 0}/{MAX_REFERRAL_WARNINGS} Warnings):</strong>{' '}
                          Respond to pending referrals within 24 hours (or inside the 5-hour final grace window) or they transfer to {MAIN_ADMIN_DISPLAY_EMAIL} with +1 warning. 3 warnings freeze your account.
                        </div>
                      </div>
                    </div>
                  )}

                  {!currentUid ? (
                    <div style={{ textAlign: 'center', padding: '40px', backgroundColor: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(12px)', borderRadius: '16px', color: '#64748b' }}>
                      <Lock style={{ width: '36px', height: '36px', color: '#94a3b8', margin: '0 auto 10px auto' }} />
                      <p style={{ fontWeight: 700, margin: '0 0 4px 0', color: '#0f172a' }}>Sign In Required</p>
                      <p style={{ fontSize: '12px', margin: '0 0 14px 0' }}>Sign in to review referrals who joined through your link and manage verification decisions.</p>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setActiveTab('profile');
                        }}
                        style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 16px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Go to Profile
                      </button>
                    </div>
                  ) : filteredJoinedReferrals.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px 20px', backgroundColor: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(12px)', borderRadius: '16px', color: '#64748b' }}>
                      <Users style={{ width: '40px', height: '40px', color: '#7c3aed', margin: '0 auto 10px auto' }} />
                      <p style={{ fontWeight: 700, margin: '0 0 6px 0', color: '#0f172a' }}>
                        {joinedReferrals.length === 0 ? 'No referrals have joined your link yet' : 'No referrals match your filter'}
                      </p>
                      <p style={{ fontSize: '12px', margin: '0 0 16px 0', lineHeight: 1.5 }}>
                        Open the 3-dot menu at the top to access your invite link, set referral trial days, and share on WhatsApp, Facebook, or X. When members join through your link, they will appear right here for your document review.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setReferralsPhoneSubView('invite');
                          setReferralsMenuOpen(true);
                        }}
                        style={{ backgroundColor: '#7c3aed', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 16px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Share2 style={{ width: '14px', height: '14px' }} /> Open Invite Link in Menu
                      </button>
                    </div>
                  ) : (
                    /* RENDER ONLY COMPACT CONTACT-LIST STYLE REFERRAL CARDS */
                    filteredJoinedReferrals.map((referral) => {
                      const statusBadge =
                        referral.status === 'approved'
                          ? { bg: '#d1fae5', color: '#047857', label: 'Approved' }
                          : referral.status === 'rejected'
                            ? { bg: '#fee2e2', color: '#dc2626', label: 'Rejected' }
                            : referral.status === 'frozen'
                              ? { bg: '#e0f2fe', color: '#0284c7', label: 'Frozen' }
                              : { bg: '#fef3c7', color: '#b45309', label: 'Pending Review' };
                      const createdMs = referral.createdAt ? new Date(referral.createdAt).getTime() : nowTickMs;
                      const warnAtMs = createdMs + REFERRAL_RESPONSE_WINDOW_MS;
                      const deadlineAtMs = referral.warningDeadlineAt
                        ? new Date(referral.warningDeadlineAt).getTime()
                        : warnAtMs + REFERRAL_WARNING_GRACE_MS;
                      const isInFiveHourGrace = referral.status === 'pending' && !referral.routedToMainAdmin && nowTickMs >= warnAtMs && nowTickMs < deadlineAtMs;
                      const isWithin24h = referral.status === 'pending' && !referral.routedToMainAdmin && nowTickMs < warnAtMs;
                      return (
                        <div key={referral.id} style={{ backgroundColor: 'rgba(255, 255, 255, 0.98)', backdropFilter: 'blur(10px)', borderRadius: '12px', padding: '10px 14px', border: isInFiveHourGrace ? '1.5px solid #f59e0b' : referral.status === 'frozen' ? '1.5px solid #7dd3fc' : '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: '8px', boxSizing: 'border-box', width: '100%' }}>
                          {/* Row 1: Avatar, Name/Email, Status, Countdown */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                              <div style={{ position: 'relative', width: '36px', height: '36px', flexShrink: 0 }}>
                                <img
                                  src={referral.selfieUrl}
                                  alt={referral.referredName || 'Referral Selfie'}
                                  onClick={() => {
                                    playClickSound();
                                    setSelectedReferralReview(referral);
                                    setRejectReasonMode(false);
                                    setFreezeReasonMode(false);
                                    setReferralRejectReason(referral.rejectionReason || '');
                                    setReferralFreezeReason(referral.frozenReason || '');
                                    setFocusedAttachment(null);
                                  }}
                                  style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: `2px solid ${statusBadge.color}`, cursor: 'pointer', display: 'block' }}
                                />
                                {referral.status === 'approved' && renderGreenVerifiedBadge(14, -2)}
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <h4 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {referral.referredName || referral.referredEmail}
                                  </h4>
                                  <span style={{ fontSize: '11px', fontWeight: 700, color: statusBadge.color }}>
                                    · {statusBadge.label}
                                  </span>
                                  {referral.status === 'pending' && referral.resubmittedAt && (
                                    <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#2563eb' }}>
                                      · Resubmitted{referral.resubmittedItem === 'selfie' ? ' (Selfie)' : referral.resubmittedItem === 'id_documents' ? ' (ID)' : referral.resubmittedItem === 'both' ? ' (Selfie & ID)' : ''}
                                    </span>
                                  )}
                                  {referral.routedToMainAdmin && (
                                    <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#059669' }}>
                                      · Escalated to Admin
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '10.5px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {referral.referredEmail} {referral.referredContact ? `· ${referral.referredContact}` : ''}
                                  {isMainAdmin && (referral.originalReferrerName || referral.originalReferrerEmail)
                                    ? ` · Link by: ${referral.originalReferrerName || referral.originalReferrerEmail}`
                                    : ''}
                                </div>
                              </div>
                            </div>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '10px',
                              fontWeight: 700,
                              color: isInFiveHourGrace ? '#b45309' : '#047857',
                              backgroundColor: isInFiveHourGrace ? '#fffbeb' : '#f0fdf4',
                              padding: '3px 8px',
                              borderRadius: '8px',
                              border: isInFiveHourGrace ? '1px solid #fcd34d' : '1px solid #bbf7d0',
                              flexShrink: 0,
                              fontVariantNumeric: 'tabular-nums'
                            }}>
                              <Clock style={{ width: '11px', height: '11px' }} />
                              {isInFiveHourGrace
                                ? `5h Grace: ${formatSlaRemaining(deadlineAtMs - nowTickMs)}`
                                : isWithin24h
                                  ? `Respond in ${formatSlaRemaining(warnAtMs - nowTickMs)}`
                                  : getSubscriptionCountdown(referral.createdAt)}
                            </div>
                          </div>

                          {/* Attached Proof of Payment Documents Section on Referral Card */}
                          <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '8px 10px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <CreditCard style={{ width: '13px', height: '13px', color: '#2563eb' }} />
                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>Subscription Proof:</span>
                                <span style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '9999px',
                                  backgroundColor: referral.paymentProofStatus === 'approved' ? '#dcfce7' : referral.paymentProofStatus === 'pending' ? '#fef3c7' : referral.paymentProofStatus === 'rejected' ? '#fee2e2' : '#f1f5f9',
                                  color: referral.paymentProofStatus === 'approved' ? '#15803d' : referral.paymentProofStatus === 'pending' ? '#b45309' : referral.paymentProofStatus === 'rejected' ? '#dc2626' : '#64748b'
                                }}>
                                  {referral.paymentProofStatus === 'approved' ? '✓ Paid & Approved' : referral.paymentProofStatus === 'pending' ? '⏳ Under Review (~12h)' : referral.paymentProofStatus === 'rejected' ? '✗ Rejected' : 'Not Uploaded'}
                                </span>
                              </div>
                              {referral.paymentProofDocuments && referral.paymentProofDocuments.length > 0 && (
                                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>
                                  {referral.paymentProofDocuments.length} document{referral.paymentProofDocuments.length === 1 ? '' : 's'} attached
                                </span>
                              )}
                            </div>

                            {/* Attached POP Documents Buttons for Full-Screen View */}
                            {referral.paymentProofDocuments && referral.paymentProofDocuments.length > 0 ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                {referral.paymentProofDocuments.map((popDoc, pIdx) => (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => {
                                      playClickSound();
                                      setSelectedReferralReview(referral);
                                      setAttachmentZoom(1);
                                      setFocusedAttachment({
                                        label: `Proof of Payment ${pIdx + 1}: ${popDoc.name || 'Receipt'}`,
                                        fileType: popDoc.fileType,
                                        dataUrl: popDoc.dataUrl
                                      });
                                    }}
                                    style={{
                                      backgroundColor: '#ffffff',
                                      color: '#0f172a',
                                      border: '1px solid #cbd5e1',
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                                    }}
                                    title="Click to view full screen"
                                  >
                                    <FileText style={{ width: '12px', height: '12px', color: '#2563eb' }} />
                                    <span style={{ maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {popDoc.name || `Proof ${pIdx + 1}`}
                                    </span>
                                    <Maximize2 style={{ width: '10px', height: '10px', color: '#64748b' }} />
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <div style={{ fontSize: '10.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                                No payment proof documents uploaded yet by this referral.
                              </div>
                            )}

                            {/* Direct Quick Approve / Reject for POP if Pending */}
                            {referral.paymentProofStatus === 'pending' && (
                              <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    const reason = prompt('Enter reason for rejecting subscription payment proof:');
                                    if (reason) {
                                      handleRejectPaymentProof(referral, reason);
                                    }
                                  }}
                                  style={{
                                    flex: 1,
                                    padding: '5px 8px',
                                    backgroundColor: '#fef2f2',
                                    color: '#dc2626',
                                    border: '1px solid #fecaca',
                                    borderRadius: '6px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                >
                                  Reject Payment
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    handleApprovePaymentProof(referral);
                                  }}
                                  style={{
                                    flex: 1,
                                    padding: '5px 8px',
                                    backgroundColor: '#059669',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '6px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                >
                                  Approve Payment &amp; Referral
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Row 3: Compact Document Downloads & Review Actions */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', paddingTop: '6px', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  handleDownloadFile(referral.selfieUrl, `selfie_${referral.referredName || 'user'}.jpg`);
                                }}
                                style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '4px 8px', fontSize: '10px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                                title="Download Selfie"
                              >
                                <Download style={{ width: '11px', height: '11px' }} /> Selfie
                              </button>
                              {referral.idDocuments.map((docItem, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    handleDownloadFile(docItem.dataUrl, docItem.name || `id_${idx + 1}.jpg`);
                                  }}
                                  style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '4px 8px', fontSize: '10px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                                  title={`Download ${docItem.name || 'ID Document'}`}
                                >
                                  <Download style={{ width: '11px', height: '11px' }} /> ID {idx + 1}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setSelectedReferralReview(referral);
                                setRejectReasonMode(false);
                                setFreezeReasonMode(false);
                                setReferralRejectReason(referral.rejectionReason || '');
                                setReferralFreezeReason(referral.frozenReason || '');
                                setFocusedAttachment(null);
                              }}
                              style={{ backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '10px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Review Full Profile
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })()}


        {/* Market Tab - Items for Sale with up to 4 Device Images & View on Map */}
        {activeTab === 'market' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', backgroundColor: '#f1f5f9', boxSizing: 'border-box', overflow: 'hidden' }}>
            {/* Background Wallpaper & Blurred Icons */}
            <div style={{ position: 'fixed', inset: 0, background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 50%, #94a3b8 100%)', zIndex: 0, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: '12%', left: '12%', filter: 'blur(8px)', opacity: 0.25, transform: 'rotate(-15deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Store style={{ width: '96px', height: '96px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '52%', left: '74%', filter: 'blur(10px)', opacity: 0.25, transform: 'rotate(20deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Tag style={{ width: '104px', height: '104px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', bottom: '12%', left: '18%', filter: 'blur(9px)', opacity: 0.25, transform: 'rotate(-25deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Wrench style={{ width: '96px', height: '96px', color: '#0f172a' }} />
            </div>

            {/* FIXED TOP HEADER WITH IDENTICAL SEARCH BAR AS SEEKERS */}
            <div style={{ position: 'relative', zIndex: 10, width: '100%', padding: '16px 16px 12px 16px', backgroundColor: 'rgba(241, 245, 249, 0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', boxSizing: 'border-box', flexShrink: 0 }}>
              <div style={{ maxWidth: '600px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box' }}>
                <form onSubmit={handleMarketSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.98)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.08)', border: '1px solid #cbd5e1', boxSizing: 'border-box', width: '100%' }}>
                  <input
                    type="text"
                    value={marketQuery}
                    onChange={(e) => setMarketQuery(e.target.value)}
                    placeholder="Search tools, materials, items for sale, or location..."
                    style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000', minWidth: 0 }}
                  />
                  <button
                    type="submit"
                    disabled={isSearchingMarket}
                    onClick={() => playClickSound()}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                    title="Search Market"
                  >
                    {isSearchingMarket ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : <Search style={{ width: '18px', height: '18px' }} />}
                  </button>
                </form>

                {/* Section Header & Sell Item Button */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: 0 }}>Items for Sale ({filteredMarketItems.length})</h3>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setActiveFeatureInfo('market');
                      }}
                      style={{ width: '22px', height: '22px', borderRadius: '50%', backgroundColor: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                      title="About Market"
                      aria-label="About Market feature"
                    >
                      <Info style={{ width: '13px', height: '13px' }} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setSettingsModalOpen(true);
                      }}
                      title="Change Country / Currency in Settings"
                      style={{ backgroundColor: '#ffffff', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '9999px', padding: '3px 9px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Coins style={{ width: '12px', height: '12px' }} />
                      {activeCurrency.code} ({activeCurrency.symbol})
                    </button>
                    {(incomingMarketRequests.length > 0 || sentMarketRequests.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setMarketRequestsDrawerOpen(true);
                        }}
                        style={{
                          backgroundColor: incomingMarketRequests.some(r => r.status === 'pending') ? '#fef3c7' : '#ffffff',
                          color: incomingMarketRequests.some(r => r.status === 'pending') ? '#b45309' : '#0f172a',
                          border: incomingMarketRequests.some(r => r.status === 'pending') ? '1px solid #fcd34d' : '1px solid #cbd5e1',
                          borderRadius: '9999px',
                          padding: '3px 9px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                      <Bell style={{ width: '12px', height: '12px', animation: notificationsEnabled && incomingMarketRequests.some(r => r.status === 'pending') ? 'bellDance 0.9s ease-in-out infinite' : 'none', transformOrigin: 'top center' }} />
                        Requests ({incomingMarketRequests.filter(r => r.status === 'pending').length > 0
                          ? `${incomingMarketRequests.filter(r => r.status === 'pending').length} New`
                          : incomingMarketRequests.length + sentMarketRequests.length})
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleOpenCreateMarketListing();
                    }}
                    style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)', flexShrink: 0 }}
                  >
                    <PlusCircle style={{ width: '14px', height: '14px' }} /> Post Item for Sale
                  </button>
                </div>
              </div>
            </div>

            {/* SCROLLABLE MARKET CARDS 2-COLUMN COMPACT GRID */}
            <div style={{ position: 'relative', zIndex: 2, flex: 1, overflowY: 'auto', padding: '12px 14px', boxSizing: 'border-box' }}>
              <div style={{ maxWidth: '640px', margin: '0 auto', width: '100%', boxSizing: 'border-box', paddingBottom: '32px' }}>
                {filteredMarketItems.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px', backgroundColor: 'rgba(255,255,255,0.88)', backdropFilter: 'blur(12px)', borderRadius: '16px', color: '#64748b' }}>
                    <ShoppingBag style={{ width: '36px', height: '36px', color: '#059669', margin: '0 auto 10px auto' }} />
                    <p style={{ fontWeight: 700, margin: '0 0 4px 0', color: '#0f172a' }}>No items for sale found</p>
                    <p style={{ fontSize: '12px', margin: 0 }}>List items for sale with up to 4 photos and pin their location to the map.</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', width: '100%', boxSizing: 'border-box' }}>
                    {filteredMarketItems.map((item) => {
                      const isOwner = Boolean(item.userId && item.userId === (currentUid || auth.currentUser?.uid));
                      const itemImages = item.images || [];
                      const displayPrice = item.priceOrReward
                        ? formatPriceWithCurrencySymbol(item.priceOrReward, activeCurrency, item.currencyCode)
                        : '';
                      const sellerLogo = (isOwner && userProfile.selfieUrl) ? userProfile.selfieUrl : item.providerLogo;
                      const sellerDisplayName = (isOwner ? `${userProfile.name} ${userProfile.surname}`.trim() : '') || item.providerName || 'Seller';
                      const sellerInitials = sellerDisplayName.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'MK';
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            playClickSound();
                            setSelectedMarketListing(item);
                          }}
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.96)',
                            backdropFilter: 'blur(12px)',
                            borderRadius: '14px',
                            border: '1px solid rgba(226, 232, 240, 0.95)',
                            boxShadow: '0 6px 16px rgba(15, 23, 42, 0.07)',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            cursor: 'pointer',
                            boxSizing: 'border-box',
                            minWidth: 0
                          }}
                        >
                          {/* Compact Item Cover Photo */}
                          <div style={{ position: 'relative', width: '100%', height: '112px', backgroundColor: '#ecfdf5', overflow: 'hidden', flexShrink: 0 }}>
                            {itemImages.length > 0 ? (
                              <img
                                src={itemImages[0]}
                                alt={item.title}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playClickSound();
                                  openFullScreenItemImages(itemImages, 0, item.title, displayPrice);
                                }}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
                              />
                            ) : (
                              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #d1fae5 0%, #ecfdf5 100%)', color: '#059669' }}>
                                <ShoppingBag style={{ width: '30px', height: '30px' }} />
                              </div>
                            )}

                            {itemImages.length > 1 && (
                              <div style={{ position: 'absolute', top: '6px', left: '6px', backgroundColor: 'rgba(15, 23, 42, 0.72)', color: '#ffffff', fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <ImageIcon style={{ width: '10px', height: '10px' }} /> {itemImages.length}
                              </div>
                            )}

                            {itemImages.length > 0 && (
                              <button
                                type="button"
                                title="View Photo Full Screen"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playClickSound();
                                  openFullScreenItemImages(itemImages, 0, item.title, displayPrice);
                                }}
                                style={{ position: 'absolute', bottom: '6px', right: '6px', width: '24px', height: '24px', borderRadius: '6px', backgroundColor: 'rgba(15, 23, 42, 0.72)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                              >
                                <Maximize2 style={{ width: '12px', height: '12px' }} />
                              </button>
                            )}

                            {displayPrice && (
                              <div style={{ position: 'absolute', bottom: '6px', left: '6px', maxWidth: 'calc(100% - 40px)', backgroundColor: '#059669', color: '#ffffff', fontSize: '11px', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', boxShadow: '0 2px 6px rgba(0,0,0,0.2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {displayPrice}
                              </div>
                            )}

                            {isOwner && (
                              <div style={{ position: 'absolute', top: '6px', right: '6px', display: 'flex', gap: '4px' }}>
                                <button
                                  type="button"
                                  title="Edit Listing"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playClickSound();
                                    handleOpenEditMarketListing(item);
                                  }}
                                  style={{ width: '24px', height: '24px', borderRadius: '6px', backgroundColor: 'rgba(255, 255, 255, 0.92)', color: '#2563eb', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                                >
                                  <Edit3 style={{ width: '12px', height: '12px' }} />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Listing"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playClickSound();
                                    setMarketListingToDelete(item);
                                  }}
                                  style={{ width: '24px', height: '24px', borderRadius: '6px', backgroundColor: 'rgba(255, 255, 255, 0.92)', color: '#dc2626', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                                >
                                  <Trash2 style={{ width: '12px', height: '12px' }} />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Compact Card Details */}
                          <div style={{ padding: '9px 10px 10px 10px', display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, justifyContent: 'space-between', minWidth: 0 }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                                <div style={{ position: 'relative', width: '24px', height: '24px', flexShrink: 0 }}>
                                  {sellerLogo ? (
                                    <img
                                      src={sellerLogo}
                                      alt={sellerDisplayName}
                                      style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid #059669', display: 'block', backgroundColor: '#ffffff' }}
                                    />
                                  ) : (
                                    <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#059669', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: 800, border: '1.5px solid #ffffff', boxShadow: '0 1px 3px rgba(5, 150, 105, 0.25)' }}>
                                      {sellerInitials}
                                    </div>
                                  )}
                                  {isOwnerVerifiedBadge(item.userId, item.providerVerified) && renderGreenVerifiedBadge(12, -3)}
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {item.title}
                                  </h4>
                                  <div style={{ fontSize: '10px', fontWeight: 600, color: '#047857', marginTop: '1px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {item.category}
                                  </div>
                                </div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '11px', color: '#64748b', marginTop: '5px', minWidth: 0 }}>
                                <MapPin style={{ width: '11px', height: '11px', color: '#059669', flexShrink: 0 }} />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.location}</span>
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: '5px', marginTop: '6px' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playClickSound();
                                  setSelectedMarketListing(item);
                                }}
                                style={{ flex: 1, backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '7px', padding: '5px 4px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', minWidth: 0 }}
                              >
                                <Eye style={{ width: '12px', height: '12px', flexShrink: 0 }} /> View
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playClickSound();
                                  handleViewListingOnMap(item);
                                }}
                                style={{ flex: 1, backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '7px', padding: '5px 4px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', minWidth: 0 }}
                              >
                                <MapPin style={{ width: '12px', height: '12px', flexShrink: 0 }} /> Map
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Profile Tab - Signup/Sign-in screen first, Face Selfie Verification, ID Upload, and Verified Profile View */}
        {activeTab === 'profile' && authStep === 'signin' && (
          <div className="w-full h-full overflow-hidden bg-white grid grid-cols-1 lg:grid-cols-12" style={{ boxSizing: 'border-box' }}>
            {/* Desktop Left Brand Panel (Fills 100% height on larger viewports) */}
            <div
              className="hidden lg:flex lg:col-span-5 xl:col-span-6 h-full flex-col justify-between p-10 xl:p-14 relative overflow-hidden"
              style={{ backgroundColor: '#0f172a', color: '#ffffff', boxSizing: 'border-box' }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'radial-gradient(circle at 20% 25%, rgba(52, 211, 153, 0.2), transparent 48%), radial-gradient(circle at 82% 78%, rgba(37, 99, 235, 0.22), transparent 52%)',
                  pointerEvents: 'none'
                }}
              />

              <div className="relative z-10 flex items-center">
                <span
                  style={{
                    fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                    fontSize: '26px',
                    fontWeight: 800,
                    letterSpacing: '-0.03em'
                  }}
                >
                  New<span style={{ color: '#34d399' }}>GiGs</span>
                </span>
              </div>

              <div className="relative z-10 max-w-md flex flex-col gap-6">
                <h1
                  style={{
                    fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                    fontSize: 'clamp(1.85rem, 3vw, 2.65rem)',
                    fontWeight: 800,
                    lineHeight: 1.12,
                    letterSpacing: '-0.025em',
                    margin: 0,
                    textWrap: 'balance'
                  }}
                >
                  Connect locally, trade skills, and work with verified neighbors.
                </h1>

                <div className="flex flex-col gap-4" style={{ color: '#cbd5e1', fontSize: '14px', lineHeight: 1.5 }}>
                  <div className="flex items-start gap-3">
                    <ShieldCheck style={{ width: '18px', height: '18px', color: '#34d399', flexShrink: 0, marginTop: '2px' }} />
                    <span>Live selfie and ID verification keep every provider and seeker accountable.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin style={{ width: '18px', height: '18px', color: '#60a5fa', flexShrink: 0, marginTop: '2px' }} />
                    <span>Discover active gigs, seekers, and local marketplace listings near your area.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <Users style={{ width: '18px', height: '18px', color: '#a7f3d0', flexShrink: 0, marginTop: '2px' }} />
                    <span>Grow your local referral network and manage work opportunities in one place.</span>
                  </div>
                </div>
              </div>

              <div className="relative z-10 flex items-center gap-2 text-xs font-medium" style={{ color: '#94a3b8' }}>
                <span>Self-Funded</span>
                <span aria-hidden="true">·</span>
                <span>Identity Verified</span>
                <span aria-hidden="true">·</span>
                <span>Community Built</span>
              </div>
            </div>

            {/* Signup / Sign-In Form Column (Scrollable on compact/mobile viewports, centered when tall) */}
            <div className="col-span-1 lg:col-span-7 xl:col-span-6 w-full h-full flex flex-col bg-white px-5 sm:px-8 overflow-y-auto overscroll-contain" style={{ boxSizing: 'border-box', WebkitOverflowScrolling: 'touch' }}>
              <div className="w-full max-w-[420px] mx-auto my-auto py-5 sm:py-6 flex flex-col">
                {/* Mobile Wordmark */}
                <div className="flex lg:hidden items-center justify-center mb-3">
                  <span
                    style={{
                      fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                      fontSize: '22px',
                      fontWeight: 800,
                      color: '#0f172a',
                      letterSpacing: '-0.03em'
                    }}
                  >
                    New<span style={{ color: '#059669' }}>GiGs</span>
                  </span>
                </div>

                {/* Compact Notice Banner (Only when gate triggered or account disabled) */}
                {(registrationGateNotice || userProfile.accountDisabled) && (
                  <div
                    style={{
                      backgroundColor: userProfile.accountDisabled ? '#fef3c7' : '#fef2f2',
                      border: userProfile.accountDisabled ? '1px solid #fcd34d' : '1px solid #fecaca',
                      color: userProfile.accountDisabled ? '#92400e' : '#b91c1c',
                      borderRadius: '11px',
                      padding: '8px 11px',
                      marginBottom: '10px',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      lineHeight: 1.35,
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      {userProfile.accountDisabled
                        ? <Power style={{ width: '14px', height: '14px', flexShrink: 0, color: '#b45309' }} />
                        : <ShieldCheck style={{ width: '14px', height: '14px', flexShrink: 0 }} />}
                      <span>
                        {userProfile.accountDisabled
                          ? 'Your account is currently disabled.'
                          : registrationGateNotice}
                      </span>
                    </div>
                    {userProfile.accountDisabled && currentUid && (
                      <button
                        type="button"
                        disabled={isUpdatingAccountStatus}
                        onClick={() => {
                          playClickSound();
                          handleToggleAccountDisabled(false);
                        }}
                        style={{
                          backgroundColor: '#059669',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '5px 10px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: isUpdatingAccountStatus ? 'wait' : 'pointer',
                          whiteSpace: 'nowrap',
                          flexShrink: 0
                        }}
                      >
                        {isUpdatingAccountStatus ? 'Enabling...' : 'Enable'}
                      </button>
                    )}
                  </div>
                )}

                {/* Heading */}
                <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                  <h2
                    style={{
                      fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                      fontSize: 'clamp(1.35rem, 2.5vw, 1.6rem)',
                      fontWeight: 800,
                      color: '#0f172a',
                      margin: '0 0 4px 0',
                      letterSpacing: '-0.02em'
                    }}
                  >
                    {authMode === 'signin' ? 'Account Sign-In' : 'Create an Account'}
                  </h2>
                  <p style={{ fontSize: '12.5px', color: '#64748b', margin: 0, lineHeight: 1.4 }}>
                    {authMode === 'signin'
                      ? 'Sign in to access your verified profile and work trade services.'
                      : 'Register a new account to start using NewGiGs.'}
                  </p>
                </div>

                {extractReferrerId(manualReferralInput || invitedByUid) && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', backgroundColor: '#ede9fe', color: '#5b21b6', borderRadius: '10px', padding: '7px 11px', marginBottom: '10px', fontSize: '11.5px', fontWeight: 700, textAlign: 'left' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Link2 style={{ width: '13px', height: '13px', flexShrink: 0 }} /> Joining through Referral Link
                    </span>
                    <span style={{ fontSize: '10px', backgroundColor: '#ffffff', padding: '2px 7px', borderRadius: '6px', color: '#6d28d9' }}>
                      {extractReferrerId(manualReferralInput || invitedByUid).slice(0, 10)}...
                    </span>
                  </div>
                )}

                {/* Mode Selector: Sign In vs Register */}
                <div style={{ display: 'flex', backgroundColor: '#f1f5f9', borderRadius: '11px', padding: '3px', marginBottom: '12px' }}>
                  <button
                    type="button"
                    disabled={authSubmitting}
                    onClick={() => {
                      playClickSound();
                      setAuthMode('signin');
                      setAuthError('');
                      setAuthSuccess('');
                    }}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: authMode === 'signin' ? '#ffffff' : 'transparent',
                      color: authMode === 'signin' ? '#0f172a' : '#64748b',
                      fontWeight: authMode === 'signin' ? 700 : 500,
                      fontSize: '13px',
                      cursor: authSubmitting ? 'not-allowed' : 'pointer',
                      boxShadow: authMode === 'signin' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                      transition: 'all 0.15s'
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    disabled={authSubmitting}
                    onClick={() => {
                      playClickSound();
                      setAuthMode('register');
                      setAuthError('');
                      setAuthSuccess('');
                    }}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: authMode === 'register' ? '#ffffff' : 'transparent',
                      color: authMode === 'register' ? '#0f172a' : '#64748b',
                      fontWeight: authMode === 'register' ? 700 : 500,
                      fontSize: '13px',
                      cursor: authSubmitting ? 'not-allowed' : 'pointer',
                      boxShadow: authMode === 'register' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                      transition: 'all 0.15s'
                    }}
                  >
                    Register
                  </button>
                </div>

                {/* Inline Error & Success Feedback (iframe-safe, replaces browser alert) */}
                {authError && (
                  <div
                    role="alert"
                    className="smooth-fade"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#b91c1c',
                      borderRadius: '10px',
                      padding: '9px 11px',
                      marginBottom: '10px',
                      fontSize: '12px',
                      fontWeight: 600,
                      lineHeight: 1.4,
                      textAlign: 'left'
                    }}
                  >
                    <AlertCircle style={{ width: '15px', height: '15px', flexShrink: 0, marginTop: '1px' }} />
                    <span>{authError}</span>
                  </div>
                )}

                {authSuccess && (
                  <div
                    role="status"
                    className="smooth-fade"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      backgroundColor: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      color: '#065f46',
                      borderRadius: '10px',
                      padding: '9px 11px',
                      marginBottom: '10px',
                      fontSize: '12px',
                      fontWeight: 600,
                      lineHeight: 1.4,
                      textAlign: 'left'
                    }}
                  >
                    <CheckCircle2 style={{ width: '15px', height: '15px', flexShrink: 0, marginTop: '1px', color: '#059669' }} />
                    <span>{authSuccess}</span>
                  </div>
                )}

                {/* Google Sign In Button */}
                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={() => {
                    playClickSound();
                    handleGoogleSignIn();
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    backgroundColor: authSubmitting ? '#f8fafc' : '#ffffff',
                    color: '#1e293b',
                    border: '1px solid #cbd5e1',
                    borderRadius: '11px',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    cursor: authSubmitting ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '10px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                    marginBottom: '10px',
                    opacity: authSubmitting ? 0.7 : 1,
                    transition: 'background-color 0.15s, opacity 0.15s'
                  }}
                >
                  <svg style={{ width: '17px', height: '17px', flexShrink: 0 }} viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  Continue with Google
                </button>

                <div style={{ display: 'flex', alignItems: 'center', margin: '8px 0 10px', color: '#94a3b8', fontSize: '11.5px' }}>
                  <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }} />
                  <span style={{ padding: '0 10px' }}>or use email</span>
                  <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }} />
                </div>

                <form onSubmit={handleEmailAuthSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'left' }}>
                  {authMode === 'register' && (
                    <div>
                      <label htmlFor="auth-referral-input" style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Referral Invite Link or Code <span style={{ color: '#94a3b8', fontWeight: 500 }}>(Optional)</span>
                      </label>
                      <input
                        id="auth-referral-input"
                        type="text"
                        value={manualReferralInput}
                        disabled={authSubmitting}
                        onChange={(e) => {
                          const val = e.target.value;
                          setManualReferralInput(val);
                          const parsed = extractReferrerId(val);
                          if (parsed) {
                            setInvitedByUid(parsed);
                            localStorage.setItem('osm_pending_referrer_uid', parsed);
                          } else if (!val.trim()) {
                            setInvitedByUid('');
                            localStorage.removeItem('osm_pending_referrer_uid');
                          }
                        }}
                        placeholder="Paste referral link (?ref=...) or code"
                        className="w-full px-3 py-2.5 rounded-[10px] border border-slate-300 text-[13px] bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email-input" style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Email Address
                    </label>
                    <input
                      id="auth-email-input"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={authSubmitting}
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (authError) setAuthError('');
                      }}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2.5 rounded-[10px] border border-slate-300 text-[13px] bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-password-input" style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password-input"
                        type={showAuthPassword ? 'text' : 'password'}
                        autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                        required
                        disabled={authSubmitting}
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          if (authError) setAuthError('');
                        }}
                        placeholder={authMode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                        className="w-full pl-3 pr-10 py-2.5 rounded-[10px] border border-slate-300 text-[13px] bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAuthPassword((v) => !v)}
                        aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label htmlFor="auth-confirm-password-input" style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Confirm Password
                      </label>
                      <input
                        id="auth-confirm-password-input"
                        type={showAuthPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        disabled={authSubmitting}
                        value={confirmPasswordInput}
                        onChange={(e) => {
                          setConfirmPasswordInput(e.target.value);
                          if (authError) setAuthError('');
                        }}
                        placeholder="Re-enter your password"
                        className={`w-full px-3 py-2.5 rounded-[10px] border text-[13px] bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                          confirmPasswordInput && confirmPasswordInput !== passwordInput
                            ? 'border-red-400 focus:ring-red-500/30 focus:border-red-500'
                            : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-500'
                        }`}
                      />
                      {confirmPasswordInput && confirmPasswordInput !== passwordInput && (
                        <p className="text-[11px] font-medium text-red-600 mt-1 mb-0">Passwords do not match.</p>
                      )}
                    </div>
                  )}

                  {authMode === 'register' && (
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '11.5px', color: '#475569', cursor: 'pointer', marginTop: '2px', lineHeight: 1.45 }}>
                      <input
                        type="checkbox"
                        checked={registerAgreedTerms}
                        disabled={authSubmitting}
                        onChange={(e) => {
                          setRegisterAgreedTerms(e.target.checked);
                          if (e.target.checked && authError.includes('Terms of Service')) {
                            setAuthError('');
                          }
                        }}
                        style={{ marginTop: '2px', accentColor: '#2563eb', cursor: 'pointer', flexShrink: 0, width: '15px', height: '15px' }}
                      />
                      <span>
                        I accept the{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            playClickSound();
                            navigateToRoute('/terms');
                          }}
                          style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '11.5px' }}
                        >
                          Terms of Service
                        </button>{' '}
                        and acknowledge the{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            playClickSound();
                            navigateToRoute('/privacy');
                          }}
                          style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '11.5px' }}
                        >
                          Privacy Policy
                        </button>
                        .
                      </span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      backgroundColor: authSubmitting ? '#60a5fa' : '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '11px',
                      fontSize: '14px',
                      fontWeight: 700,
                      cursor: authSubmitting ? 'wait' : 'pointer',
                      marginTop: '4px',
                      boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'background-color 0.15s'
                    }}
                  >
                    {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {authMode === 'signin'
                      ? (authSubmitting ? 'Signing In...' : 'Sign In')
                      : (authSubmitting ? 'Creating Account...' : 'Register Account')}
                  </button>

                  <p style={{ textAlign: 'center', fontSize: '12.5px', color: '#64748b', margin: '4px 0 0 0' }}>
                    {authMode === 'signin' ? (
                      <>Need an account? <button type="button" onClick={() => { playClickSound(); setAuthMode('register'); setAuthError(''); setAuthSuccess(''); }} style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0 }}>Register</button></>
                    ) : (
                      <>Already registered? <button type="button" onClick={() => { playClickSound(); setAuthMode('signin'); setAuthError(''); setAuthSuccess(''); }} style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0 }}>Sign In</button></>
                    )}
                  </p>

                  <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '11.5px', color: '#64748b' }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        navigateToRoute('/terms');
                      }}
                      style={{ background: 'none', border: 'none', color: '#64748b', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '11.5px', fontWeight: 500 }}
                    >
                      Terms of Service
                    </button>
                    <span aria-hidden="true">•</span>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        navigateToRoute('/privacy');
                      }}
                      style={{ background: 'none', border: 'none', color: '#64748b', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '11.5px', fontWeight: 500 }}
                    >
                      Privacy Policy
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'profile' && authStep !== 'signin' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', overflowY: 'auto', backgroundColor: '#f8fafc', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}>
            <div style={{ position: 'relative', width: '100%', minHeight: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
              {/* Executive Profile Header */}
              <header style={{ width: '100%', backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 pb-5">
                  <div className="flex items-start justify-between gap-4">
                    {authStep === 'verified_profile' ? (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0 flex-1">
                        <div style={{ position: 'relative', width: '76px', height: '76px', flexShrink: 0 }}>
                          {userProfile.selfieUrl ? (
                            <img
                              src={userProfile.selfieUrl}
                              alt={`${userProfile.name || 'Member'} profile portrait`}
                              referrerPolicy="no-referrer"
                              style={{ width: '76px', height: '76px', borderRadius: '18px', objectFit: 'cover', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)', display: 'block' }}
                            />
                          ) : (
                            <div style={{ width: '76px', height: '76px', borderRadius: '18px', backgroundColor: '#0f172a', color: '#ffffff', fontSize: '24px', fontWeight: 700, fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #0f172a' }}>
                              {initials}
                            </div>
                          )}
                          {isUserProfileVerifiedBadge && renderGreenVerifiedBadge(24, -4)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h1 style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif", fontSize: 'clamp(1.375rem, 2.4vw, 1.75rem)', fontWeight: 700, color: '#0f172a', margin: 0, letterSpacing: '-0.025em', lineHeight: 1.2 }}>
                              {userProfile.name || 'Member'} {userProfile.surname}
                            </h1>
                            {userProfile.isLocked && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: '#047857' }}>
                                <ShieldCheck style={{ width: '14px', height: '14px', flexShrink: 0 }} />
                                Verified Account
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs sm:text-[13px]" style={{ color: '#64748b' }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                              {isMainAdmin ? MAIN_ADMIN_DISPLAY_NAME : userProfile.email}
                            </span>
                            {userProfile.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '280px' }}>{userProfile.location}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span style={{ fontWeight: 600, color: '#334155' }}>
                              {activeCurrency.countryName} ({activeCurrency.code} {activeCurrency.symbol})
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#0f172a', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <ShieldCheck style={{ width: '20px', height: '20px' }} />
                        </div>
                        <div className="min-w-0">
                          <h1 style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif", fontSize: '19px', fontWeight: 700, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                            Identity Verification
                          </h1>
                          <p style={{ fontSize: '13px', color: '#64748b', margin: '2px 0 0 0' }}>
                            Complete account verification to activate your NewGiGs provider profile
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Top-right Header Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setActiveFeatureInfo('profile');
                        }}
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '10px',
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: '#475569',
                          transition: 'background-color 0.15s ease, border-color 0.15s ease'
                        }}
                        title="About Profile"
                        aria-label="About Profile feature"
                      >
                        <Info style={{ width: '17px', height: '17px' }} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setSettingsModalOpen(true);
                        }}
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '10px',
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: '#0f172a',
                          transition: 'background-color 0.15s ease, border-color 0.15s ease'
                        }}
                        title="Settings"
                        aria-label="Profile Settings"
                      >
                        <Settings style={{ width: '17px', height: '17px' }} />
                      </button>
                    </div>
                  </div>

                  {/* Verified Account Key Metrics Strip */}
                  {authStep === 'verified_profile' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4" style={{ borderTop: '1px solid #f1f5f9' }}>
                      <div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>Active Services</div>
                        <div style={{ fontSize: '17px', fontWeight: 700, color: '#0f172a', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                          {myServices.filter(s => s.isOnline !== false).length}{' '}
                          <span style={{ fontSize: '13px', fontWeight: 500, color: '#64748b' }}>/ {myServices.length}</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>Completed GiGs</div>
                        <div style={{ fontSize: '17px', fontWeight: 700, color: '#0f172a', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                          {myServices.reduce((sum, s) => sum + (s.completedGigs || 0), 0)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>Billing Currency</div>
                        <div style={{ fontSize: '17px', fontWeight: 700, color: '#0f172a', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                          {activeCurrency.code} <span style={{ fontSize: '13px', fontWeight: 500, color: '#64748b' }}>({activeCurrency.symbol})</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>Account State</div>
                        <div style={{ fontSize: '15px', fontWeight: 700, marginTop: '3px', color: userProfile.isFrozen ? '#dc2626' : userProfile.accountDisabled ? '#b45309' : userProfile.isLocked ? '#047857' : '#1d4ed8', display: 'flex', alignItems: 'center', gap: '5px', fontVariantNumeric: 'tabular-nums' }}>
                          {userProfile.isFrozen ? (
                            <>
                              <Snowflake style={{ width: '14px', height: '14px' }} />
                              Frozen ({userProfile.warningCount || 3}/3)
                            </>
                          ) : userProfile.accountDisabled ? (
                            <>
                              <Power style={{ width: '14px', height: '14px' }} />
                              Paused
                            </>
                          ) : userProfile.isLocked ? (
                            <>
                              <Lock style={{ width: '14px', height: '14px' }} />
                              Verified{(userProfile.warningCount || 0) > 0 ? ` · ${userProfile.warningCount}/3 Warn` : ''}
                            </>
                          ) : (
                            <>
                              <Edit3 style={{ width: '14px', height: '14px' }} />
                              Editing
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </header>

              {/* Main Profile Workspace */}
              <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 flex-1 flex flex-col gap-6" style={{ boxSizing: 'border-box' }}>
                {userProfile.isFrozen && !isMainAdmin && (
                  <div style={{
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    borderRadius: '14px',
                    padding: '16px 18px',
                    fontSize: '13px',
                    lineHeight: 1.5,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '14px', color: '#dc2626' }}>
                      <Snowflake style={{ width: '17px', height: '17px', flexShrink: 0 }} />
                      Account Frozen · {userProfile.warningCount || 3} / {MAX_REFERRAL_WARNINGS} Warnings Reached
                    </div>
                    <div>
                      {userProfile.frozenReason || 'Your account has been frozen after receiving 3 warnings for not responding to referrals within the 24-hour + 5-hour window.'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#7f1d1d' }}>
                      Contact {MAIN_ADMIN_DISPLAY_NAME} for review and account reinstatement.
                    </div>
                  </div>
                )}

                {(!currentUid || !userProfile.isVerified || userProfile.accountDisabled) && (
                  <div style={{
                    backgroundColor: '#ffffff',
                    border: userProfile.accountDisabled ? '1px solid #fcd34d' : registrationGateNotice ? '1px solid #fecaca' : '1px solid #cbd5e1',
                    color: userProfile.accountDisabled ? '#92400e' : registrationGateNotice ? '#b91c1c' : '#1e293b',
                    borderRadius: '14px',
                    padding: '14px 18px',
                    fontSize: '13px',
                    fontWeight: 500,
                    lineHeight: 1.45,
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {userProfile.accountDisabled
                        ? <Power style={{ width: '17px', height: '17px', flexShrink: 0, color: '#d97706' }} />
                        : <ShieldCheck style={{ width: '17px', height: '17px', flexShrink: 0, color: registrationGateNotice ? '#dc2626' : '#0f172a' }} />}
                      <span>
                        {userProfile.accountDisabled
                          ? 'Your account is currently disabled. Your profile and services are paused until you re-enable them.'
                          : (registrationGateNotice || 'Verification required: Complete identity verification to unlock all features of NewGiGs.')}
                      </span>
                    </div>
                    {userProfile.accountDisabled && currentUid && (
                      <button
                        type="button"
                        disabled={isUpdatingAccountStatus}
                        onClick={() => {
                          playClickSound();
                          handleToggleAccountDisabled(false);
                        }}
                        style={{
                          backgroundColor: '#059669',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '10px',
                          padding: '9px 16px',
                          fontSize: '13px',
                          fontWeight: 600,
                          cursor: isUpdatingAccountStatus ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0
                        }}
                      >
                        <Power style={{ width: '14px', height: '14px' }} />
                        {isUpdatingAccountStatus ? 'Enabling...' : 'Enable Account'}
                      </button>
                    )}
                  </div>
                )}

                {/* STEP 2: VERIFY FACE SELFIE */}
                {authStep === 'verify_selfie' && (
                  <div className="flex-1 flex items-center justify-center py-2">
                    <div className="w-full max-w-lg" style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '28px', boxSizing: 'border-box' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', gap: '8px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>
                          {resubmitMode === 'selfie'
                            ? 'Resubmit Face Selfie'
                            : resubmitMode === 'both'
                              ? 'Resubmission · Step 1 of 2'
                              : 'Step 1 of 2 · Portrait Check'}
                        </span>
                        {resubmitMode !== 'none' ? (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              cancelReferralResubmission();
                            }}
                            style={{ background: 'none', border: 'none', color: '#475569', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                          >
                            Cancel
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>50%</span>
                        )}
                      </div>
                      <div style={{ width: '100%', height: '4px', backgroundColor: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden', marginBottom: '22px' }}>
                        <div style={{ width: resubmitMode === 'selfie' ? '100%' : '50%', height: '100%', backgroundColor: '#0f172a' }} />
                      </div>

                      {resubmitMode !== 'none' && myReferralRecord?.rejectionReason && (
                        <div style={{ marginBottom: '16px', padding: '10px 12px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', fontSize: '12.5px', color: '#b91c1c', lineHeight: 1.45 }}>
                          <strong>Previous rejection reason:</strong> {myReferralRecord.rejectionReason}
                        </div>
                      )}

                      <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
                        {resubmitMode !== 'none' ? 'Resubmit Live Face Selfie' : 'Live Face Selfie'}
                      </h2>
                      <p style={{ fontSize: '13.5px', color: '#64748b', margin: '0 0 20px 0', lineHeight: 1.5 }}>
                        {resubmitMode === 'selfie'
                          ? 'Capture or upload a clearer front-facing photo in good lighting to send your referral back for review.'
                          : 'Capture a clear live front-facing selfie. It will be used as your profile picture, map location pin, Seekers logo, and on your Market items.'}
                      </p>

                      <div style={{ position: 'relative', width: '100%', height: '250px', margin: '0 auto 20px auto', borderRadius: '14px', overflow: 'hidden', backgroundColor: '#0f172a', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {tempSelfie ? (
                          <img src={tempSelfie} alt="Selfie preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : cameraError ? (
                          <div style={{ padding: '20px', color: '#cbd5e1', fontSize: '13px', textAlign: 'center', maxWidth: '300px', lineHeight: 1.5 }}>
                            <Camera style={{ width: '28px', height: '28px', margin: '0 auto 10px auto', color: '#94a3b8' }} />
                            <div>{cameraErrorMessage || 'Camera access is unavailable. Allow camera access or upload a clear selfie photo below to continue.'}</div>
                          </div>
                        ) : (
                          <>
                            <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
                            {cameraLoading && !cameraActive && (
                              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 23, 42, 0.72)', color: '#e2e8f0', fontSize: '13px', gap: '8px' }}>
                                <Camera style={{ width: '24px', height: '24px', color: '#94a3b8' }} />
                                <span>Requesting camera access...</span>
                              </div>
                            )}
                          </>
                        )}
                        <canvas ref={canvasRef} style={{ display: 'none' }} />
                      </div>

                      <div style={{ display: 'flex', gap: '10px', flexDirection: 'column', width: '100%' }}>
                        {!tempSelfie ? (
                          <>
                            {!cameraError ? (
                              <button
                                type="button"
                                disabled={!cameraActive}
                                onClick={() => {
                                  playClickSound();
                                  captureSelfie();
                                }}
                                style={{ width: '100%', minHeight: '44px', padding: '11px 18px', backgroundColor: cameraActive ? '#0f172a' : '#64748b', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '14px', fontWeight: 600, cursor: cameraActive ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                              >
                                <Camera style={{ width: '16px', height: '16px' }} /> {cameraActive ? 'Capture Selfie' : 'Starting Camera...'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  startCamera();
                                }}
                                style={{ width: '100%', minHeight: '44px', padding: '11px 18px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                              >
                                <Camera style={{ width: '16px', height: '16px' }} /> Allow / Retry Camera
                              </button>
                            )}
                            <input
                              type="file"
                              id="selfie-fallback-upload"
                              accept="image/*"
                              capture="user"
                              onChange={handleSelfieFallbackFile}
                              style={{ display: 'none' }}
                            />
                            <label
                              htmlFor="selfie-fallback-upload"
                              style={{ width: '100%', minHeight: '44px', padding: '10px 18px', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '13.5px', fontWeight: 600, cursor: 'pointer', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                            >
                              <Upload style={{ width: '15px', height: '15px' }} />
                              {cameraError ? 'Take or Upload Selfie' : 'Upload Photo Instead'}
                            </label>
                          </>
                        ) : (
                          <div style={{ display: 'flex', gap: '10px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setTempSelfie(null);
                              }}
                              style={{ flex: 1, minHeight: '44px', padding: '11px 16px', backgroundColor: '#ffffff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '13.5px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Retake
                            </button>
                            <button
                              type="button"
                              disabled={isResubmittingVerification}
                              onClick={() => {
                                playClickSound();
                                handleSelfieSubmit();
                              }}
                              style={{ flex: 1, minHeight: '44px', padding: '11px 16px', backgroundColor: isResubmittingVerification ? '#64748b' : '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '13.5px', fontWeight: 600, cursor: isResubmittingVerification ? 'not-allowed' : 'pointer' }}
                            >
                              {isResubmittingVerification
                                ? 'Submitting...'
                                : resubmitMode === 'selfie'
                                  ? 'Submit New Selfie'
                                  : resubmitMode === 'both'
                                    ? 'Save & Continue to ID'
                                    : 'Confirm & Continue'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 3: UPLOAD ID DOCUMENT */}
                {authStep === 'verify_id' && (
                  <div className="flex-1 flex items-center justify-center py-2">
                    <div className="w-full max-w-lg" style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '28px', boxSizing: 'border-box' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', gap: '8px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>
                          {resubmitMode === 'id'
                            ? 'Resubmit ID Documents'
                            : resubmitMode === 'both'
                              ? 'Resubmission · Step 2 of 2'
                              : 'Step 2 of 2 · Government ID'}
                        </span>
                        {resubmitMode !== 'none' ? (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              cancelReferralResubmission();
                            }}
                            style={{ background: 'none', border: 'none', color: '#475569', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                          >
                            Cancel
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>100%</span>
                        )}
                      </div>
                      <div style={{ width: '100%', height: '4px', backgroundColor: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden', marginBottom: '22px' }}>
                        <div style={{ width: '100%', height: '100%', backgroundColor: '#0f172a' }} />
                      </div>

                      {resubmitMode !== 'none' && myReferralRecord?.rejectionReason && (
                        <div style={{ marginBottom: '16px', padding: '10px 12px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', fontSize: '12.5px', color: '#b91c1c', lineHeight: 1.45 }}>
                          <strong>Previous rejection reason:</strong> {myReferralRecord.rejectionReason}
                        </div>
                      )}

                      <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
                        {resubmitMode !== 'none' ? 'Resubmit ID Documents' : 'Attach ID Documents'}
                      </h2>
                      <p style={{ fontSize: '13.5px', color: '#64748b', margin: '0 0 20px 0', lineHeight: 1.5 }}>
                        {resubmitMode === 'id'
                          ? (myReferralItemStatuses.selfieStatus === 'approved'
                            ? 'Your face selfie is already approved — no need to capture it again. Upload updated ID document(s) from your device (up to 3 files) to send back for review.'
                            : 'Upload clearer images or a PDF of your government-issued ID from your device (up to 3 files) to send your referral back for review.')
                          : 'Upload clear images or a PDF of your government-issued ID from your device (up to 3 files, such as front and back).'}
                      </p>

                      <div style={{ width: '100%', border: '1.5px dashed #cbd5e1', borderRadius: '14px', padding: '28px 20px', backgroundColor: '#f8fafc', marginBottom: '16px', textAlign: 'center', boxSizing: 'border-box' }}>
                        <input
                          type="file"
                          id="id-upload"
                          multiple
                          onChange={handleIdUpload}
                          accept="image/*,.pdf"
                          style={{ display: 'none' }}
                        />
                        <label htmlFor="id-upload" style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                          <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0f172a' }}>
                            <Upload style={{ width: '18px', height: '18px' }} />
                          </div>
                          <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#0f172a' }}>
                            {uploadedIdDocs.length > 0 ? 'Add another document from device (up to 3)' : 'Upload ID document(s) from device'}
                          </span>
                          <span style={{ fontSize: '12px', color: '#64748b' }}>PNG, JPG, or PDF accepted</span>
                        </label>
                      </div>

                      {uploadedIdDocs.length > 0 && (
                        <div style={{ width: '100%', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', marginBottom: '18px' }}>
                          {uploadedIdDocs.map((docItem, idx) => (
                            <div
                              key={idx}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                backgroundColor: '#ffffff',
                                padding: '10px 12px',
                                borderBottom: idx < uploadedIdDocs.length - 1 ? '1px solid #f1f5f9' : 'none'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                                {docItem.fileType.startsWith('image/') ? (
                                  <img src={docItem.dataUrl} alt={docItem.name} style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #e2e8f0', flexShrink: 0 }} />
                                ) : (
                                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    <FileText style={{ width: '18px', height: '18px', color: '#0f172a' }} />
                                  </div>
                                )}
                                <span style={{ fontSize: '13px', fontWeight: 500, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{docItem.name}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  handleRemoveIdDoc(idx);
                                }}
                                style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', padding: '6px', flexShrink: 0 }}
                                title="Remove document"
                              >
                                <X style={{ width: '16px', height: '16px' }} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleFinalVerificationSubmit();
                        }}
                        disabled={uploadedIdDocs.length === 0 || isResubmittingVerification}
                        style={{ width: '100%', minHeight: '44px', padding: '12px 18px', backgroundColor: uploadedIdDocs.length > 0 && !isResubmittingVerification ? '#0f172a' : '#cbd5e1', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '14px', fontWeight: 600, cursor: uploadedIdDocs.length > 0 && !isResubmittingVerification ? 'pointer' : 'not-allowed' }}
                      >
                        {isResubmittingVerification
                          ? 'Submitting...'
                          : resubmitMode === 'id'
                            ? 'Submit Updated ID Documents'
                            : resubmitMode === 'both'
                              ? 'Submit Selfie & ID for Review'
                              : 'Submit Verification'}
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 4: VERIFIED PROFILE WORKSPACE */}
                {authStep === 'verified_profile' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
                    {/* Left Column: Referral Notice & Account Details */}
                    <div className="lg:col-span-5 flex flex-col gap-5">
                      {myReferralRecord && (
                        <div style={{
                          width: '100%',
                          padding: '14px 16px',
                          borderRadius: '14px',
                          backgroundColor: '#ffffff',
                          border: myReferralRecord.status === 'approved'
                            ? '1px solid #a7f3d0'
                            : myReferralRecord.status === 'rejected'
                              ? '1px solid #fecaca'
                              : myReferralRecord.status === 'frozen'
                                ? '1px solid #bae6fd'
                                : '1px solid #fde68a',
                          textAlign: 'left',
                          boxSizing: 'border-box'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569' }}>Referral Standing</span>
                            <span style={{
                              fontSize: '12.5px',
                              fontWeight: 700,
                              textTransform: 'capitalize',
                              color: myReferralRecord.status === 'approved'
                                ? '#047857'
                                : myReferralRecord.status === 'rejected'
                                  ? '#dc2626'
                                  : myReferralRecord.status === 'frozen'
                                    ? '#0369a1'
                                    : '#b45309'
                            }}>
                              {myReferralRecord.status}
                            </span>
                          </div>
                          {myReferralRecord.status === 'pending' && myReferralRecord.resubmittedAt && (
                            <div style={{ marginTop: '6px', fontSize: '12px', color: '#92400e', lineHeight: 1.45 }}>
                              Resubmitted {myReferralRecord.resubmittedItem === 'selfie' ? 'new face selfie' : myReferralRecord.resubmittedItem === 'id_documents' ? 'updated ID documents' : 'new face selfie and ID documents'} — waiting for your referrer to review again.
                            </div>
                          )}
                          {myReferralRecord.status === 'rejected' && (() => {
                            const selfieRejected = myReferralItemStatuses.selfieStatus === 'rejected';
                            const idRejected = myReferralItemStatuses.idStatus === 'rejected';
                            const selfieOnlyRejected = selfieRejected && !idRejected;
                            const idOnlyRejected = idRejected && !selfieRejected;
                            return (
                              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {myReferralRecord.rejectionReason && (
                                  <div style={{ fontSize: '12px', color: '#b91c1c', lineHeight: 1.45 }}>
                                    <strong>Reason:</strong> {myReferralRecord.rejectionReason}
                                  </div>
                                )}
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '11.5px', fontWeight: 600 }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '8px', backgroundColor: myReferralItemStatuses.selfieStatus === 'approved' ? '#ecfdf5' : '#fef2f2', color: myReferralItemStatuses.selfieStatus === 'approved' ? '#047857' : '#b91c1c', border: myReferralItemStatuses.selfieStatus === 'approved' ? '1px solid #a7f3d0' : '1px solid #fecaca' }}>
                                    {myReferralItemStatuses.selfieStatus === 'approved' ? <CheckCircle2 style={{ width: '13px', height: '13px' }} /> : <XCircle style={{ width: '13px', height: '13px' }} />}
                                    Face Selfie: {myReferralItemStatuses.selfieStatus === 'approved' ? 'Approved' : 'Rejected'}
                                  </span>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '8px', backgroundColor: myReferralItemStatuses.idStatus === 'approved' ? '#ecfdf5' : '#fef2f2', color: myReferralItemStatuses.idStatus === 'approved' ? '#047857' : '#b91c1c', border: myReferralItemStatuses.idStatus === 'approved' ? '1px solid #a7f3d0' : '1px solid #fecaca' }}>
                                    {myReferralItemStatuses.idStatus === 'approved' ? <CheckCircle2 style={{ width: '13px', height: '13px' }} /> : <XCircle style={{ width: '13px', height: '13px' }} />}
                                    ID Documents: {myReferralItemStatuses.idStatus === 'approved' ? 'Approved' : 'Rejected'}
                                  </span>
                                </div>
                                <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                                  {selfieOnlyRejected
                                    ? 'Your ID documents are already approved. You only need to capture a new face selfie.'
                                    : idOnlyRejected
                                      ? 'Your face selfie is already approved. You only need to upload updated ID documents.'
                                      : 'Please resubmit both your face selfie and ID documents for your referrer to review again.'}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                  {selfieOnlyRejected && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        playClickSound();
                                        startReferralResubmission('selfie');
                                      }}
                                      style={{ flex: '1 1 160px', minHeight: '38px', padding: '8px 12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '9px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                    >
                                      <Camera style={{ width: '14px', height: '14px' }} /> Resubmit Face Selfie
                                    </button>
                                  )}
                                  {idOnlyRejected && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        playClickSound();
                                        startReferralResubmission('id');
                                      }}
                                      style={{ flex: '1 1 160px', minHeight: '38px', padding: '8px 12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '9px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                    >
                                      <Upload style={{ width: '14px', height: '14px' }} /> Resubmit ID Documents
                                    </button>
                                  )}
                                  {!selfieOnlyRejected && !idOnlyRejected && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          playClickSound();
                                          startReferralResubmission('both');
                                        }}
                                        style={{ flex: '1 1 160px', minHeight: '38px', padding: '8px 12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '9px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                      >
                                        <ShieldCheck style={{ width: '14px', height: '14px' }} /> Resubmit Both (Selfie &amp; ID)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          playClickSound();
                                          startReferralResubmission('selfie');
                                        }}
                                        style={{ flex: '1 1 110px', minHeight: '38px', padding: '8px 12px', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '9px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                      >
                                        <Camera style={{ width: '14px', height: '14px' }} /> Selfie Only
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          playClickSound();
                                          startReferralResubmission('id');
                                        }}
                                        style={{ flex: '1 1 110px', minHeight: '38px', padding: '8px 12px', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '9px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                      >
                                        <Upload style={{ width: '14px', height: '14px' }} /> ID Only
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                          {myReferralRecord.status === 'frozen' && (
                            <div style={{ marginTop: '6px', fontSize: '12px', color: '#0369a1' }}>
                              {myReferralRecord.frozenReason ? `Account Frozen: ${myReferralRecord.frozenReason}` : 'Your referral account has been frozen by your referrer.'}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Subscription Trial & Bank Transfer Payout Card */}
                      <div style={{
                        width: '100%',
                        padding: '18px 20px',
                        borderRadius: '16px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
                        textAlign: 'left',
                        boxSizing: 'border-box'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <CreditCard style={{ width: '18px', height: '18px' }} />
                            </div>
                            <div>
                              <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', margin: 0, fontFamily: "'Outfit', sans-serif" }}>
                                Subscription &amp; Trial
                              </h3>
                              <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>Trial countdown &amp; bank transfer</p>
                            </div>
                          </div>
                          {(() => {
                            const trialStart = myReferralRecord?.createdAt ? new Date(myReferralRecord.createdAt).getTime() : Date.now();
                            const trialMs = referralTrialDays * 24 * 60 * 60 * 1000;
                            const elapsedMs = Date.now() - trialStart;
                            const remainingMs = trialMs - elapsedMs;
                            const isApprovedSub = myReferralRecord?.paymentProofStatus === 'approved';
                            const isExpired = remainingMs <= 0 && !isApprovedSub;
                            return (
                              <span style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                padding: '4px 10px',
                                borderRadius: '9999px',
                                backgroundColor: isApprovedSub ? '#dcfce7' : isExpired ? '#fef2f2' : '#eff6ff',
                                color: isApprovedSub ? '#15803d' : isExpired ? '#dc2626' : '#2563eb'
                              }}>
                                {isApprovedSub ? 'Active (Paid)' : isExpired ? 'Trial Expired' : 'Trial Active'}
                              </span>
                            );
                          })()}
                        </div>

                        {(() => {
                          const trialStart = myReferralRecord?.createdAt ? new Date(myReferralRecord.createdAt).getTime() : Date.now();
                          const trialMs = referralTrialDays * 24 * 60 * 60 * 1000;
                          const elapsedMs = Date.now() - trialStart;
                          const remainingMs = trialMs - elapsedMs;
                          const isApprovedSub = myReferralRecord?.paymentProofStatus === 'approved';
                          const isExpired = remainingMs <= 0 && !isApprovedSub;
                          const refBank = myReferralRecord?.referrerBankDetails || DEFAULT_BANK_DETAILS;
                          const defaultProfit = getSubscriptionProfitPerReferral(activeCurrency);
                          const perReferralProfit = customSubMonthlyFee > 0 ? customSubMonthlyFee : defaultProfit;

                          if (isApprovedSub) {
                            return (
                              <div style={{ fontSize: '13px', color: '#15803d', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '12px 14px' }}>
                                ✓ Your monthly subscription is active and paid via bank transfer to your referrer.
                              </div>
                            );
                          }

                          if (remainingMs > 0) {
                            return (
                              <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                                Your free trial is active. Once your trial ends, a monthly subscription fee of <strong>{formatCurrencyBalance(perReferralProfit, activeCurrency)}</strong> will be due via bank transfer to your referrer.
                              </div>
                            );
                          }

                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              <div style={{ fontSize: '13px', color: '#991b1b', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px 14px', lineHeight: 1.45 }}>
                                <strong>Trial Expired:</strong> Please transfer <strong>{formatCurrencyBalance(perReferralProfit, activeCurrency)}</strong> to your referrer's bank account below and upload your payment proof document.
                              </div>

                              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '12px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <Landmark style={{ width: '15px', height: '15px', color: '#2563eb' }} /> Referrer Bank Details
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Bank:</span> <strong style={{ color: '#0f172a' }}>{refBank.bankName}</strong></div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Account Holder:</span> <strong style={{ color: '#0f172a' }}>{refBank.accountHolder}</strong></div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Account Number:</span> <strong style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{refBank.accountNumber}</strong></div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Branch / Routing:</span> <strong style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{refBank.routingOrBranchCode}</strong></div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Reference:</span> <strong style={{ color: '#059669', fontVariantNumeric: 'tabular-nums' }}>{refBank.paymentReference}</strong></div>
                              </div>

                              {myReferralRecord?.paymentProofStatus === 'pending' && (
                                <div style={{ fontSize: '13px', color: '#b45309', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '10px 12px' }}>
                                  ⏳ Payment proof submitted. Waiting for referrer approval.
                                </div>
                              )}

                              {myReferralRecord?.paymentProofStatus === 'rejected' && (
                                <div style={{ fontSize: '13px', color: '#dc2626', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 12px' }}>
                                  <strong>Payment Proof Rejected:</strong> {myReferralRecord.paymentProofRejectionReason || 'Please upload a valid payment receipt.'}
                                </div>
                              )}

                              {myReferralRecord?.paymentProofStatus !== 'pending' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                  <input
                                    type="file"
                                    id="payment-proof-upload"
                                    multiple
                                    accept="*/*"
                                    onChange={handlePaymentProofUpload}
                                    style={{ display: 'none' }}
                                  />
                                  <label
                                    htmlFor="payment-proof-upload"
                                    style={{ width: '100%', padding: '10px', backgroundColor: '#f8fafc', border: '1.5px dashed #cbd5e1', borderRadius: '10px', textAlign: 'center', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: '#0f172a', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                  >
                                    <Upload style={{ width: '15px', height: '15px' }} /> Upload Proof of Payment (Any Format from Device)
                                  </label>

                                  {paymentProofFiles.length > 0 && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                      {paymentProofFiles.map((f, i) => (
                                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: '#f1f5f9', padding: '4px 8px', borderRadius: '8px', fontSize: '12px' }}>
                                          <FileText style={{ width: '13px', height: '13px', color: '#2563eb' }} />
                                          <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isSubmittingPaymentProof || paymentProofFiles.length === 0}
                                    onClick={() => {
                                      playClickSound();
                                      handleUploadPaymentProofSubmit();
                                    }}
                                    style={{
                                      width: '100%',
                                      padding: '11px',
                                      backgroundColor: paymentProofFiles.length > 0 ? '#0f172a' : '#cbd5e1',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: '10px',
                                      fontSize: '13.5px',
                                      fontWeight: 700,
                                      cursor: paymentProofFiles.length > 0 ? 'pointer' : 'not-allowed'
                                    }}
                                  >
                                    {isSubmittingPaymentProof ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite', margin: '0 auto' }} /> : 'Submit Proof of Payment'}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {userProfile.isLocked ? (
                        <section style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                          <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <div>
                              <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                                Account Information
                              </h2>
                              <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>Verified identity and contact details</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setProfileForm(userProfile);
                                setUserProfile(prev => ({ ...prev, isLocked: false }));
                              }}
                              style={{ padding: '8px 14px', backgroundColor: '#f8fafc', color: '#0f172a', border: '1px solid #e2e8f0', borderRadius: '9px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}
                            >
                              <Edit3 style={{ width: '14px', height: '14px' }} /> Edit
                            </button>
                          </div>

                          <div style={{ padding: '4px 20px 8px 20px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', padding: '13px 0', borderBottom: '1px solid #f1f5f9', fontSize: '13.5px' }}>
                              <span style={{ color: '#64748b', flexShrink: 0 }}>Full Name</span>
                              <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{userProfile.name} {userProfile.surname}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', padding: '13px 0', borderBottom: '1px solid #f1f5f9', fontSize: '13.5px' }}>
                              <span style={{ color: '#64748b', flexShrink: 0 }}>Location</span>
                              <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{userProfile.location || 'Not set'}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', padding: '13px 0', borderBottom: '1px solid #f1f5f9', fontSize: '13.5px' }}>
                              <span style={{ color: '#64748b', flexShrink: 0 }}>Contact</span>
                              <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{userProfile.contact || 'Not set'}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', padding: '13px 0', borderBottom: '1px solid #f1f5f9', fontSize: '13.5px' }}>
                              <span style={{ color: '#64748b', flexShrink: 0 }}>Email</span>
                              <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right', wordBreak: 'break-all' }}>{userProfile.email}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', padding: '13px 0', fontSize: '13.5px' }}>
                              <span style={{ color: '#64748b', flexShrink: 0 }}>Country &amp; Currency</span>
                              <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{activeCurrency.countryName} · {activeCurrency.code} ({activeCurrency.symbol})</span>
                            </div>
                          </div>
                        </section>
                      ) : (
                        <form onSubmit={handleSaveProfile} style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                          <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <div>
                              <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                                Edit Account Information
                              </h2>
                              <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>Update your verified profile details</p>
                            </div>
                          </div>

                          <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                              <div>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>First Name</label>
                                <input
                                  type="text"
                                  required
                                  value={profileForm.name}
                                  onChange={(e) => setProfileForm(prev => ({ ...prev, name: e.target.value }))}
                                  placeholder="First name"
                                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                                />
                              </div>
                              <div>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>Surname</label>
                                <input
                                  type="text"
                                  required
                                  value={profileForm.surname}
                                  onChange={(e) => setProfileForm(prev => ({ ...prev, surname: e.target.value }))}
                                  placeholder="Surname"
                                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                                />
                              </div>
                            </div>

                            <div style={{ position: 'relative' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                                <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>Location</label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    handleAutoDetectLocation();
                                  }}
                                  disabled={isAutoDetecting}
                                  style={{ background: 'none', border: 'none', color: '#0f172a', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                                >
                                  {isAutoDetecting ? <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} /> : <Navigation style={{ width: '12px', height: '12px' }} />} Auto-Set Location
                                </button>
                              </div>
                              <input
                                type="text"
                                required
                                value={profileForm.location}
                                onChange={(e) => handleProfileLocationInputChange(e.target.value)}
                                placeholder="Type location or click Auto-Set..."
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                              />
                              {profileLocationSuggestions.length > 0 && (
                                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', marginTop: '4px', zIndex: 10, boxShadow: '0 10px 25px rgba(15,23,42,0.1)', overflow: 'hidden' }}>
                                  {profileLocationSuggestions.map((s, idx) => (
                                    <div
                                      key={idx}
                                      onClick={() => {
                                        playClickSound();
                                        const sCode = s?.address?.country_code ? String(s.address.country_code).toUpperCase() : undefined;
                                        const sCountry = s?.address?.country || undefined;
                                        if (sCode && localStorage.getItem('osm_currency_manual') !== 'true') {
                                          applyDetectedCountry(sCode, sCountry, false);
                                        }
                                        setProfileForm(prev => ({
                                          ...prev,
                                          location: s.display_name,
                                          ...(sCode ? { countryCode: sCode, countryName: sCountry || '' } : {})
                                        }));
                                        setProfileLocationSuggestions([]);
                                      }}
                                      style={{ padding: '9px 12px', fontSize: '12.5px', color: '#1e293b', cursor: 'pointer', borderBottom: idx < profileLocationSuggestions.length - 1 ? '1px solid #f1f5f9' : 'none', display: 'flex', alignItems: 'center', gap: '8px' }}
                                    >
                                      <MapPin style={{ width: '13px', height: '13px', color: '#64748b', flexShrink: 0 }} />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.display_name}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>Contact Number</label>
                              <input
                                type="text"
                                required
                                value={profileForm.contact}
                                onChange={(e) => setProfileForm(prev => ({ ...prev, contact: e.target.value }))}
                                placeholder="Phone or WhatsApp"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>Email Address</label>
                              <input
                                type="email"
                                required
                                value={profileForm.email}
                                onChange={(e) => setProfileForm(prev => ({ ...prev, email: e.target.value }))}
                                placeholder="Email address"
                                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                              />
                            </div>

                            <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  setProfileForm(userProfile);
                                  setProfileLocationSuggestions([]);
                                  setUserProfile(prev => ({ ...prev, isLocked: true }));
                                }}
                                style={{ flex: 1, minHeight: '44px', padding: '10px 16px', backgroundColor: '#ffffff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '13.5px', fontWeight: 600, cursor: 'pointer' }}
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                onClick={() => playClickSound()}
                                style={{ flex: 2, minHeight: '44px', padding: '10px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '13.5px', fontWeight: 600, cursor: 'pointer' }}
                              >
                                Save &amp; Lock
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Right Column: MY SERVICES DIRECTORY */}
                    <section className="lg:col-span-7" style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                      <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <div>
                          <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                            My Services
                          </h2>
                          <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0', fontVariantNumeric: 'tabular-nums' }}>
                            {myServices.length} {myServices.length === 1 ? 'listing' : 'listings'} · Manage live visibility on Map &amp; Seekers
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleCreateService('service');
                          }}
                          style={{ backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '9px 15px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}
                        >
                          <PlusCircle style={{ width: '15px', height: '15px' }} /> Add Service
                        </button>
                      </div>

                      {myServices.length === 0 ? (
                        <div style={{ padding: '44px 24px', textAlign: 'center' }}>
                          <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
                            <Briefcase style={{ width: '20px', height: '20px' }} />
                          </div>
                          <div style={{ fontSize: '15px', fontWeight: 600, color: '#0f172a', marginBottom: '4px' }}>
                            No services listed yet
                          </div>
                          <p style={{ fontSize: '13px', color: '#64748b', margin: '0 auto 18px auto', maxWidth: '340px', lineHeight: 1.5 }}>
                            Publish your first service listing to appear on the live map and connect with nearby Seekers.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleCreateService('service');
                            }}
                            style={{ backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 18px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <PlusCircle style={{ width: '15px', height: '15px' }} /> Create First Service
                          </button>
                        </div>
                      ) : (
                        <div>
                          {myServices.map((srv, idx) => {
                            const isOnline = srv.isOnline !== false;
                            return (
                              <div
                                key={srv.id}
                                style={{
                                  padding: '16px 20px',
                                  borderBottom: idx < myServices.length - 1 ? '1px solid #f1f5f9' : 'none',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '14px',
                                  backgroundColor: '#ffffff'
                                }}
                              >
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        playClickSound();
                                        setSelectedServiceProfile(srv);
                                      }}
                                      style={{ background: 'none', border: 'none', padding: 0, fontSize: '14.5px', fontWeight: 700, color: '#0f172a', cursor: 'pointer', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}
                                    >
                                      {srv.name}
                                    </button>
                                    <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#64748b' }}>
                                      · {srv.trade}
                                    </span>
                                  </div>

                                  {srv.description && (
                                    <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {srv.description}
                                    </p>
                                  )}

                                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', marginTop: '7px', fontSize: '12px' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600, color: isOnline ? '#047857' : '#64748b' }}>
                                      {isOnline ? <CheckCircle2 style={{ width: '13px', height: '13px' }} /> : <EyeOff style={{ width: '13px', height: '13px' }} />}
                                      {isOnline ? 'Online · Visible on Map & Seekers' : 'Offline · Hidden'}
                                    </span>
                                    <span aria-hidden="true" style={{ color: '#cbd5e1' }}>·</span>
                                    <span style={{ color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                                      {srv.completedGigs || 0} completed
                                    </span>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playClickSound();
                                      handleOpenEditService(srv);
                                    }}
                                    style={{ width: '36px', height: '36px', backgroundColor: '#ffffff', color: '#334155', border: '1px solid #e2e8f0', borderRadius: '9px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    title="Edit Service"
                                    aria-label={`Edit ${srv.name}`}
                                  >
                                    <Edit3 style={{ width: '15px', height: '15px' }} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playClickSound();
                                      setServiceToDelete(srv);
                                    }}
                                    style={{ width: '36px', height: '36px', backgroundColor: '#ffffff', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '9px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    title="Delete Service"
                                    aria-label={`Delete ${srv.name}`}
                                  >
                                    <Trash2 style={{ width: '15px', height: '15px' }} />
                                  </button>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={isOnline}
                                    onClick={() => {
                                      playClickSound();
                                      handleToggleServiceOnline(srv);
                                    }}
                                    aria-label={isOnline ? 'Turn service off' : 'Turn service on'}
                                    style={{ width: '44px', height: '24px', borderRadius: '9999px', backgroundColor: isOnline ? '#059669' : '#cbd5e1', border: 'none', padding: '2px', cursor: 'pointer', position: 'relative', flexShrink: 0, transition: 'background-color 0.2s' }}
                                  >
                                    <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#ffffff', transform: isOnline ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s', boxShadow: '0 1px 2px rgba(15,23,42,0.18)' }} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* FULL SERVICE BOARD MODAL (Shown when clicked on Map or Profile button) */}
      {selectedServiceProfile && (() => {
        const boardService = services.find(s => s.id === selectedServiceProfile.id) || selectedServiceProfile;
        const isBoardGig = isGigPostItem(boardService);
        const isBoardOnline = isBoardGig
          ? (boardService.manuallyOffline !== true && isGigScheduleDue(boardService, Math.max(nowTickMs, Date.now())))
          : boardService.isOnline !== false;
        const isBoardOwner = Boolean(boardService.userId && boardService.userId === (currentUid || auth.currentUser?.uid));
        const hasAppliedToBoardGig = isBoardGig && appliedGigIds.includes(boardService.id);
        const boardGigApplicants = isBoardGig && isBoardOwner ? incomingGigApplications.filter(a => a.serviceId === boardService.id) : [];
        return (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 2500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '460px', padding: '28px 24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)', position: 'relative', textAlign: 'center', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedServiceProfile(null);
                }}
                style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>

              {(() => {
                const isOwnBoardSvc = Boolean(boardService.userId && boardService.userId === (currentUid || auth.currentUser?.uid));
                const effectiveBoardLogo = (isOwnBoardSvc && userProfile.selfieUrl) ? userProfile.selfieUrl : boardService.providerLogo;
                const isBoardVerified = isOwnerVerifiedBadge(boardService.userId, boardService.providerVerified);
                return (
                  <div style={{ position: 'relative', width: '80px', height: '80px', margin: '0 auto 14px auto' }}>
                    {effectiveBoardLogo ? (
                      <img src={effectiveBoardLogo} alt="Logo" style={{ width: '80px', height: '80px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', display: 'block', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }} />
                    ) : (
                      <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '26px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }}>
                        {boardService.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    {isBoardVerified && renderGreenVerifiedBadge(24, -1)}
                  </div>
                );
              })()}

              <h3 style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>{boardService.name}</h3>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-block', backgroundColor: isBoardGig ? '#eff6ff' : '#dbeafe', color: '#1d4ed8', fontSize: '12px', fontWeight: 600, padding: '3px 12px', borderRadius: '9999px' }}>
                  {isBoardGig ? `${boardService.trade} GiG Post` : `${boardService.trade} Provider`}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: isBoardOnline ? '#dcfce7' : '#f1f5f9', color: isBoardOnline ? '#15803d' : '#64748b', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: isBoardOnline ? '#16a34a' : '#94a3b8' }} />
                  {isBoardOnline ? (isBoardGig ? 'Open' : 'Online') : (isBoardGig ? 'Closed' : 'Offline')}
                </span>
              </div>

              {boardService.description && (
                <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '12px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>
                    {isBoardGig ? 'GiG Description' : 'Service Description'}
                  </div>
                  <p style={{ fontSize: '13px', color: '#1e293b', margin: 0, lineHeight: 1.5 }}>{boardService.description}</p>
                </div>
              )}

              <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Work Trade:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{boardService.trade}</span>
                </div>
                {isBoardGig && boardService.budget && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                    <span style={{ color: '#64748b', flexShrink: 0 }}>Budget / Reward:</span>
                    <span style={{ fontWeight: 700, color: '#059669', textAlign: 'right' }}>{activeCurrency.symbol}{boardService.budget} ({activeCurrency.code})</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Location:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{boardService.location}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Map Coordinates:</span>
                  <span style={{ fontWeight: 600, color: '#475569', textAlign: 'right' }}>{Number(boardService.lat).toFixed(4)}, {Number(boardService.lng).toFixed(4)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Contact:</span>
                  <span style={{ fontWeight: 600, color: '#059669', textAlign: 'right' }}>{boardService.contact}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Rating:</span>
                  <span style={{ fontWeight: 600, color: '#b45309', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    ⭐ {boardService.rating}
                    {boardService.ratingCount ? ` (${boardService.ratingCount} reviews)` : ' (New)'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Completed GiGs:</span>
                  <span style={{ fontWeight: 600, color: '#059669' }}>{boardService.completedGigs || 0}</span>
                </div>
              </div>

              {isBoardGig && isBoardOwner && boardGigApplicants.length > 0 && (
                <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '14px', padding: '12px', textAlign: 'left', marginBottom: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Seekers Who Applied ({boardGigApplicants.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {boardGigApplicants.map(app => (
                      <div key={app.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12.5px', backgroundColor: '#ffffff', padding: '7px 10px', borderRadius: '10px', border: '1px solid #dbeafe' }}>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>{app.clientName}</span>
                        <span style={{ color: '#64748b', fontSize: '11.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{app.clientEmail || 'Seeker'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {boardService.lastRating && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '14px', padding: '10px 14px', textAlign: 'left', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: boardService.lastReview ? '4px' : 0 }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#b45309', textTransform: 'uppercase' }}>Latest Client Review</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                      {[1, 2, 3, 4, 5].map(starNum => (
                        <Star
                          key={starNum}
                          style={{
                            width: '12px',
                            height: '12px',
                            fill: starNum <= (boardService.lastRating || 0) ? '#f59e0b' : 'transparent',
                            color: starNum <= (boardService.lastRating || 0) ? '#f59e0b' : '#cbd5e1'
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  {boardService.lastReview && (
                    <p style={{ fontSize: '12px', color: '#78350f', fontStyle: 'italic', margin: 0 }}>"{boardService.lastReview}"</p>
                  )}
                </div>
              )}

              {/* Owner Controls from Map & App */}
              {isBoardOwner && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px', padding: '12px', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: isBoardOnline ? '#166534' : '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Power style={{ width: '14px', height: '14px' }} />
                      {isBoardGig
                        ? (isBoardOnline ? 'GiG Status: Open' : 'GiG Status: Closed')
                        : (isBoardOnline ? 'Service Status: Online' : 'Service Status: Offline')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleToggleServiceOnline(boardService);
                      }}
                      aria-label={isBoardOnline ? 'Turn listing off' : 'Turn listing on'}
                      style={{ width: '44px', height: '24px', borderRadius: '9999px', backgroundColor: isBoardOnline ? '#16a34a' : '#94a3b8', border: 'none', padding: '2px', cursor: 'pointer', position: 'relative', transition: 'background-color 0.2s' }}
                    >
                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#ffffff', transform: isBoardOnline ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleOpenEditService(boardService);
                      }}
                      style={{ flex: 1, padding: '9px 12px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <Edit3 style={{ width: '14px', height: '14px' }} /> {isBoardGig ? 'Edit GiG' : 'Edit Service'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setServiceToDelete(boardService);
                      }}
                      style={{ flex: 1, padding: '9px 12px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <Trash2 style={{ width: '14px', height: '14px' }} /> {isBoardGig ? 'Delete GiG' : 'Delete Service'}
                    </button>
                  </div>
                </div>
              )}

              {!(!isBoardGig && isBoardOwner) && (
                <button
                  type="button"
                  disabled={!isBoardOnline || isBoardOwner || hasAppliedToBoardGig}
                  onClick={() => {
                    playClickSound();
                    setSelectedServiceProfile(null);
                    if (isBoardGig) {
                      handleApplyToGig(boardService);
                    } else {
                      handleHireService(boardService);
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '12px',
                    backgroundColor: (!isBoardOnline || isBoardOwner) ? '#cbd5e1' : (hasAppliedToBoardGig ? '#dcfce7' : (isBoardGig ? '#2563eb' : '#0f172a')),
                    color: (!isBoardOnline || isBoardOwner) ? '#64748b' : (hasAppliedToBoardGig ? '#15803d' : '#ffffff'),
                    border: 'none',
                    borderRadius: '12px',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: (!isBoardOnline || isBoardOwner || hasAppliedToBoardGig) ? 'not-allowed' : 'pointer',
                    boxShadow: (isBoardOnline && !isBoardOwner && !hasAppliedToBoardGig) ? '0 4px 12px rgba(15, 23, 42, 0.25)' : 'none'
                  }}
                >
                  {isBoardGig
                    ? (!isBoardOnline
                      ? 'GiG Currently Closed'
                      : (isBoardOwner
                        ? 'Your GiG Post'
                        : (hasAppliedToBoardGig ? 'Application Sent' : `Apply for GiG`)))
                    : (!isBoardOnline
                      ? 'Service Currently Offline'
                      : `Hire ${boardService.name}`)}
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* DELETE SERVICE CONFIRMATION MODAL */}
      {serviceToDelete && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', zIndex: 2800, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', textAlign: 'center', boxSizing: 'border-box' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <Trash2 style={{ width: '28px', height: '28px' }} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>Delete Service?</h3>
            <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{serviceToDelete.name}</strong> ({serviceToDelete.trade})? It will be removed from the map and Seekers.
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                disabled={isDeletingService}
                onClick={() => {
                  playClickSound();
                  setServiceToDelete(null);
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Keep Service
              </button>
              <button
                type="button"
                disabled={isDeletingService}
                onClick={() => {
                  playClickSound();
                  handleConfirmDeleteService();
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                {isDeletingService ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} /> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT SERVICE MODAL FORM */}
      {createModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: 2600, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '480px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', position: 'relative', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Briefcase style={{ width: '20px', height: '20px', color: '#2563eb' }} />{' '}
                {editingService
                  ? (createPostType === 'gig' ? 'Edit GiG Post' : 'Edit Service')
                  : (createPostType === 'gig' ? 'Create GiG Post' : 'Add Service to Seekers')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCreateModalOpen(false);
                  setEditingService(null);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            <form onSubmit={handleCreateServiceSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Work Trade Selection */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Work Trade</label>
                <select
                  value={trade}
                  onChange={(e) => setTrade(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                >
                  {WORK_TRADES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              {/* Name or Company Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  {createPostType === 'gig' ? 'GiG Title or Poster Name' : 'Name or Company Name'}
                </label>
                <input
                  type="text"
                  required
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder={createPostType === 'gig' ? 'e.g. Fix Kitchen Sink Leak' : 'e.g. Apex Electrical Services'}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              {/* Service / GiG Description */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  {createPostType === 'gig' ? 'GiG Description' : 'Service Description'}
                </label>
                <textarea
                  required
                  maxLength={500}
                  rows={3}
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  placeholder={createPostType === 'gig' ? 'Describe the job, what you need done, and any requirements...' : 'Describe your service, experience, and what you offer...'}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

              {/* Location with Suggestions & GPS Auto-detect */}
              <div style={{ position: 'relative', zIndex: 40 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Chosen Location (City, Area, or Address)</label>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleAutoDetectGigLocation();
                    }}
                    disabled={isAutoDetectingGigLoc}
                    style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                  >
                    <Compass style={{ width: '13px', height: '13px' }} />
                    {isAutoDetectingGigLoc ? 'Detecting...' : 'Use Current GPS'}
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={locationInput}
                    onFocus={() => {
                      setLocationInputFocused(true);
                      if (locationInput.trim().length >= 2 && locationSuggestions.length === 0 && !isLoadingLocationSuggestions) {
                        handleLocationInputChange(locationInput, true);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => setLocationInputFocused(false), 180);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setLocationInputFocused(false);
                      }
                    }}
                    onChange={(e) => handleLocationInputChange(e.target.value)}
                    placeholder="e.g. London, UK or Ontario, Canada"
                    style={{ width: '100%', padding: '10px 36px 10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                  />
                  {isLoadingLocationSuggestions ? (
                    <Loader2 style={{ position: 'absolute', right: '11px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: '#2563eb', animation: 'spin 1s linear infinite', pointerEvents: 'none' }} />
                  ) : locationInput ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        playClickSound();
                        handleLocationInputChange('');
                      }}
                      aria-label="Clear location"
                      style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <X style={{ width: '15px', height: '15px' }} />
                    </button>
                  ) : null}
                </div>
                {locationInputFocused && locationInput.trim().length >= 2 && (isLoadingLocationSuggestions || locationSuggestions.length > 0 || locationSearchPerformed) && (
                  <div
                    role="listbox"
                    aria-label="Location suggestions"
                    style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', marginTop: '6px', zIndex: 50, boxShadow: '0 14px 32px rgba(15, 23, 42, 0.16)', maxHeight: '220px', overflowY: 'auto' }}
                  >
                    {isLoadingLocationSuggestions && locationSuggestions.length === 0 ? (
                      <div style={{ padding: '12px 14px', fontSize: '12.5px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Loader2 style={{ width: '14px', height: '14px', color: '#2563eb', animation: 'spin 1s linear infinite', flexShrink: 0 }} />
                        <span>Searching locations...</span>
                      </div>
                    ) : locationSuggestions.length > 0 ? (
                      locationSuggestions.map((s, idx) => (
                        <button
                          key={`${s.lat ?? idx}-${s.lon ?? idx}-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            playClickSound();
                            setLocationInput(s.display_name);
                            const parsedLat = parseFloat(s.lat);
                            const parsedLng = parseFloat(s.lon);
                            if (isFinite(parsedLat) && isFinite(parsedLng)) {
                              setSelectedGigCoords({ lat: parsedLat, lng: parsedLng });
                            } else {
                              setSelectedGigCoords(null);
                            }
                            setLocationSuggestions([]);
                            setLocationSearchPerformed(false);
                            setLocationSuggestionsFailed(false);
                            setIsLoadingLocationSuggestions(false);
                            setLocationInputFocused(false);
                          }}
                          style={{ width: '100%', textAlign: 'left', backgroundColor: '#ffffff', border: 'none', borderBottom: idx < locationSuggestions.length - 1 ? '1px solid #f1f5f9' : 'none', padding: '10px 14px', cursor: 'pointer', display: 'flex', alignItems: 'flex-start', gap: '9px' }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f1f5f9')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                        >
                          <MapPin style={{ width: '15px', height: '15px', color: '#2563eb', flexShrink: 0, marginTop: '2px' }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {s.primary || s.display_name}
                            </div>
                            {s.secondary && (
                              <div style={{ fontSize: '11.5px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                                {s.secondary}
                              </div>
                            )}
                          </div>
                        </button>
                      ))
                    ) : locationSuggestionsFailed ? (
                      <div style={{ padding: '12px 14px', fontSize: '12.5px', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span>Could not load suggestions right now.</span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleLocationInputChange(locationInput, true)}
                          style={{ backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: '8px', padding: '4px 10px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <div style={{ padding: '12px 14px', fontSize: '12.5px', color: '#64748b' }}>
                        No matching locations found. Try a broader city or area name.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Budget & Schedule (GiG posts only) */}
              {createPostType === 'gig' && (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Budget / Reward ({activeCurrency.code})</label>
                    <input
                      type="text"
                      value={gigBudget}
                      onChange={(e) => setGigBudget(e.target.value)}
                      placeholder="e.g. 250 or 500.00"
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Schedule Publish Date &amp; Time (Optional)</label>
                    <input
                      type="datetime-local"
                      value={gigScheduledPublishAt}
                      onChange={(e) => setGigScheduledPublishAt(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                    />
                    <p style={{ fontSize: '10.5px', color: '#64748b', margin: '4px 0 0 0' }}>If set to a future date &amp; time, the gig will automatically appear in Available Nearby GiGs at that exact time.</p>
                  </div>
                </>
              )}

              {/* Contact Information */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Contact Information</label>
                <input
                  type="text"
                  required
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="Phone number, email, or WhatsApp"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isCreating}
                style={{ width: '100%', padding: '12px', backgroundColor: createPostType === 'gig' ? '#2563eb' : '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', marginTop: '8px', boxShadow: '0 4px 14px rgba(15, 23, 42, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                {isCreating
                  ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} />
                  : (editingService
                    ? (createPostType === 'gig' ? 'Save GiG Changes' : 'Save Service Changes')
                    : (createPostType === 'gig' ? 'Post GiG to Map' : 'Publish Service'))}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SUCCESS / REJECTION POPUP */}
      {successModalOpen && (() => {
        const isRejected = successMessage === 'Rejected';
        return (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
              <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: isRejected ? '#fee2e2' : '#d1fae5', color: isRejected ? '#dc2626' : '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
                {isRejected ? <XCircle style={{ width: '36px', height: '36px' }} /> : <CheckCircle2 style={{ width: '36px', height: '36px' }} />}
              </div>
              <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                {isRejected ? 'Rejected' : <>Congratulations! <Sparkles style={{ width: '20px', height: '20px', color: '#f59e0b' }} /></>}
              </h3>
              <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 24px 0', lineHeight: 1.5 }}>
                {isRejected ? 'Referral has been successfully rejected.' : successMessage}
              </p>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSuccessModalOpen(false);
                  if (successMessage.includes('Verification complete')) {
                    setActiveTab('gigs');
                  }
                }}
                style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                OK
              </button>
            </div>
          </div>
        );
      })()}

      {/* BLOCKING REFERRAL REJECTION POP-UP — MUST RESUBMIT BEFORE USING THE APP */}
      {typeof document !== 'undefined' &&
        isReferralRejectedGate &&
        !showLaunchSplash &&
        !showTrustBoard &&
        authStep !== 'signin' &&
        resubmitMode === 'none' &&
        myReferralRecord &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Verification Rejected"
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.78)',
              backdropFilter: 'blur(8px)',
              zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              boxSizing: 'border-box'
            }}
          >
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '22px',
                width: '100%',
                maxWidth: '420px',
                padding: '28px 24px 22px 24px',
                textAlign: 'center',
                boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.45)',
                border: '1px solid #fecaca',
                boxSizing: 'border-box'
              }}
            >
              <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
                <XCircle style={{ width: '34px', height: '34px' }} />
              </div>

              <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '21px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>
                Verification Rejected
              </h3>
              {(() => {
                const selfieRejected = myReferralItemStatuses.selfieStatus === 'rejected';
                const idRejected = myReferralItemStatuses.idStatus === 'rejected';
                const selfieOnlyRejected = selfieRejected && !idRejected;
                const idOnlyRejected = idRejected && !selfieRejected;
                return (
                  <>
                    <p style={{ fontSize: '13.5px', color: '#475569', margin: '0 0 14px 0', lineHeight: 1.5 }}>
                      {selfieOnlyRejected
                        ? 'Your face selfie was rejected, but your ID documents are approved. You only need to capture a new face selfie — no need to upload your ID documents again.'
                        : idOnlyRejected
                          ? 'Your ID documents were rejected, but your face selfie is approved. You only need to upload updated ID documents — no need to capture your face selfie again.'
                          : 'Your referral verification was rejected. Please resubmit both your face selfie and ID documents before continuing to use the app.'}
                    </p>

                    <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px', fontSize: '12px', fontWeight: 600 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '8px', backgroundColor: myReferralItemStatuses.selfieStatus === 'approved' ? '#ecfdf5' : '#fef2f2', color: myReferralItemStatuses.selfieStatus === 'approved' ? '#047857' : '#b91c1c', border: myReferralItemStatuses.selfieStatus === 'approved' ? '1px solid #a7f3d0' : '1px solid #fecaca' }}>
                        {myReferralItemStatuses.selfieStatus === 'approved' ? <CheckCircle2 style={{ width: '14px', height: '14px' }} /> : <XCircle style={{ width: '14px', height: '14px' }} />}
                        Face Selfie: {myReferralItemStatuses.selfieStatus === 'approved' ? 'Approved' : 'Rejected'}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '8px', backgroundColor: myReferralItemStatuses.idStatus === 'approved' ? '#ecfdf5' : '#fef2f2', color: myReferralItemStatuses.idStatus === 'approved' ? '#047857' : '#b91c1c', border: myReferralItemStatuses.idStatus === 'approved' ? '1px solid #a7f3d0' : '1px solid #fecaca' }}>
                        {myReferralItemStatuses.idStatus === 'approved' ? <CheckCircle2 style={{ width: '14px', height: '14px' }} /> : <XCircle style={{ width: '14px', height: '14px' }} />}
                        ID Documents: {myReferralItemStatuses.idStatus === 'approved' ? 'Approved' : 'Rejected'}
                      </span>
                    </div>

                    {myReferralRecord.rejectionReason && (
                      <div
                        style={{
                          backgroundColor: '#fef2f2',
                          border: '1px solid #fecaca',
                          borderRadius: '12px',
                          padding: '12px 14px',
                          marginBottom: '18px',
                          textAlign: 'left',
                          fontSize: '13px',
                          color: '#b91c1c',
                          lineHeight: 1.45
                        }}
                      >
                        <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#991b1b', marginBottom: '4px' }}>
                          Rejection Reason
                        </div>
                        <div>{myReferralRecord.rejectionReason}</div>
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {selfieOnlyRejected && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            startReferralResubmission('selfie');
                          }}
                          style={{ width: '100%', minHeight: '44px', padding: '11px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '11px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                          <Camera style={{ width: '16px', height: '16px' }} /> Resubmit Face Selfie
                        </button>
                      )}
                      {idOnlyRejected && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            startReferralResubmission('id');
                          }}
                          style={{ width: '100%', minHeight: '44px', padding: '11px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '11px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                          <Upload style={{ width: '16px', height: '16px' }} /> Resubmit ID Documents
                        </button>
                      )}
                      {!selfieOnlyRejected && !idOnlyRejected && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              startReferralResubmission('both');
                            }}
                            style={{ width: '100%', minHeight: '44px', padding: '11px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '11px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                          >
                            <ShieldCheck style={{ width: '16px', height: '16px' }} /> Resubmit Both (Selfie &amp; ID)
                          </button>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                startReferralResubmission('selfie');
                              }}
                              style={{ flex: 1, minHeight: '40px', padding: '9px 12px', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                            >
                              <Camera style={{ width: '14px', height: '14px' }} /> Selfie Only
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                startReferralResubmission('id');
                              }}
                              style={{ flex: 1, minHeight: '40px', padding: '9px 12px', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                            >
                              <Upload style={{ width: '14px', height: '14px' }} /> ID Only
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </>
                );
              })()}

              <button
                type="button"
                onClick={async () => {
                  playClickSound();
                  stopCamera();
                  setResubmitMode('none');
                  await signOutUser(auth);
                }}
                style={{ marginTop: '14px', background: 'none', border: 'none', color: '#64748b', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', padding: '6px 10px' }}
              >
                Sign out
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* WELCOME BACK ANIMATED POP-UP MESSAGE */}
      {welcomeBackModalOpen && welcomeBackUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Welcome Back"
          onClick={() => {
            playClickSound();
            setWelcomeBackModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(8px)',
            zIndex: 9996,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            animation: 'fadeIn 0.25s ease-out'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '26px',
              width: '100%',
              maxWidth: '370px',
              padding: '28px 24px 22px 24px',
              textAlign: 'center',
              boxShadow: '0 26px 56px -12px rgba(15, 23, 42, 0.4)',
              border: '1.5px solid #a7f3d0',
              animation: 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
              boxSizing: 'border-box',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {/* Animated Greeting Avatar / Badge */}
            <div
              style={{
                position: 'relative',
                width: '74px',
                height: '74px',
                margin: '0 auto 14px auto',
                animation: 'starPop 0.6s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              {welcomeBackUser.selfieUrl ? (
                <img
                  src={welcomeBackUser.selfieUrl}
                  alt={welcomeBackUser.name}
                  style={{
                    width: '74px',
                    height: '74px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '3px solid #10b981',
                    boxShadow: '0 8px 20px rgba(16, 185, 129, 0.3)',
                    display: 'block'
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '74px',
                    height: '74px',
                    borderRadius: '50%',
                    backgroundColor: '#d1fae5',
                    color: '#059669',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #a7f3d0'
                  }}
                >
                  <Sparkles style={{ width: '34px', height: '34px' }} />
                </div>
              )}
              <div
                style={{
                  position: 'absolute',
                  bottom: '-2px',
                  right: '-2px',
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  backgroundColor: '#0f172a',
                  color: '#34d399',
                  border: '2px solid #ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Sparkles style={{ width: '13px', height: '13px' }} />
              </div>
            </div>

            <h3
              style={{
                fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                fontSize: '22px',
                fontWeight: 800,
                color: '#0f172a',
                margin: '0 0 6px 0',
                letterSpacing: '-0.02em'
              }}
            >
              Welcome Back, {welcomeBackUser.name}!
            </h3>
            <p style={{ fontSize: '13.5px', color: '#475569', margin: '0 0 18px 0', lineHeight: 1.5 }}>
              Great to see you again. Your verified profile and local map are ready.
            </p>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setWelcomeBackModalOpen(false);
              }}
              style={{
                width: '100%',
                padding: '12px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.25)'
              }}
            >
              Continue
            </button>

            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: '3px',
                backgroundColor: '#e2e8f0'
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background: 'linear-gradient(90deg, #10b981 0%, #3b82f6 100%)',
                  transformOrigin: 'left center',
                  animation: 'splashProgressFill 5s linear forwards'
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* LOGOUT PASSIVE INCOME & SHARE LINK POP-UP */}
      {logoutSharePopupOpen && (
        <div
          onClick={() => {
            playClickSound();
            setLogoutSharePopupOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(10px)',
            zIndex: 9996,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            animation: 'welcomeOverlayFade 0.25s ease-out both'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              maxHeight: '90vh',
              overflowY: 'auto',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '24px 20px 20px',
              boxShadow: '0 24px 56px rgba(15, 23, 42, 0.34)',
              border: '1px solid #e2e8f0',
              position: 'relative',
              animation: 'welcomePopCard 0.42s cubic-bezier(0.22, 1, 0.36, 1) both'
            }}
          >
            {/* Top Bar: Status / Back + Skip Button */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '8px' }}>
              {logoutShareStep === 'steps' ? (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setLogoutShareStep('ask');
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    color: '#0f172a',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <ChevronLeft style={{ width: '14px', height: '14px' }} />
                  Back
                </button>
              ) : (
                <span
                  style={{
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: '#059669'
                  }}
                >
                  Signed Out · Offline
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setLogoutSharePopupOpen(false);
                }}
                aria-label="Skip pop-up"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 12px',
                  minHeight: '32px',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Skip
                <X style={{ width: '14px', height: '14px' }} />
              </button>
            </div>

            {logoutShareStep === 'ask' ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                <div
                  style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '16px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '16px'
                  }}
                >
                  <Coins style={{ width: '28px', height: '28px', color: '#059669' }} />
                </div>

                <h3
                  style={{
                    margin: '0 0 8px',
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: '22px',
                    fontWeight: 800,
                    color: '#0f172a',
                    letterSpacing: '-0.02em',
                    lineHeight: 1.2
                  }}
                >
                  Want to Earn a Passive Monthly Income?
                </h3>

                <p
                  style={{
                    margin: '0 0 18px',
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: '13.5px',
                    lineHeight: 1.55,
                    color: '#475569'
                  }}
                >
                  Share your personal referral link before you go and earn a recurring{' '}
                  <strong style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                    {formatCurrencyBalance(perReferralProfit, activeCurrency)}/month
                  </strong>{' '}
                  subscription for every verified member who joins through you.
                </p>

                <div
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    marginBottom: '18px',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#059669' }}>
                    Monthly Subscription Program
                  </span>
                  <span style={{ fontSize: '12.5px', color: '#334155', lineHeight: 1.45 }}>
                    Tap below to get your referral link and exact step-by-step instructions, or skip to return to sign-in.
                  </span>
                </div>

                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setLogoutShareStep('steps');
                    }}
                    style={{
                      width: '100%',
                      minHeight: '46px',
                      padding: '12px 16px',
                      backgroundColor: '#0f172a',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '12px',
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                      fontSize: '14px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 8px 20px rgba(15, 23, 42, 0.22)'
                    }}
                  >
                    Continue to Earn Passive Guide
                    <ChevronRight style={{ width: '16px', height: '16px' }} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setLogoutSharePopupOpen(false);
                    }}
                    style={{
                      width: '100%',
                      minHeight: '44px',
                      padding: '10px 16px',
                      backgroundColor: '#f1f5f9',
                      color: '#334155',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                      fontSize: '13.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Skip Guide
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h3
                  style={{
                    margin: '0 0 4px',
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: '20px',
                    fontWeight: 800,
                    color: '#0f172a',
                    letterSpacing: '-0.02em'
                  }}
                >
                  Exact Steps to Earn Monthly
                </h3>
                <p
                  style={{
                    margin: '0 0 14px',
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: '12.5px',
                    color: '#64748b',
                    lineHeight: 1.45
                  }}
                >
                  Follow these 4 steps to turn referrals into recurring monthly subscription payouts:
                </p>

                {/* Numbered Steps */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                  {[
                    {
                      step: '1',
                      title: 'Copy or Share Your Referral Link',
                      desc: 'Use the Copy Link or Share Link buttons below to send your unique invite link to friends, tradespeople, or sellers.'
                    },
                    {
                      step: '2',
                      title: 'Referrals Register & Verify Identity',
                      desc: 'When someone signs up via your link, they upload a selfie and ID so you can confirm they are real.'
                    },
                    {
                      step: '3',
                      title: 'Approve & Configure Payouts',
                      desc: `Sign back in, approve them in the Referrals tab, and open the 3-dot menu to set your monthly fee (${formatCurrencyBalance(perReferralProfit, activeCurrency)}/mo), ${referralTrialDays}-day trial, and bank transfer details.`
                    },
                    {
                      step: '4',
                      title: 'Collect Passive Monthly Subscriptions',
                      desc: 'Once their trial completes, each approved member pays your monthly subscription rate every month.'
                    }
                  ].map((item) => (
                    <div
                      key={item.step}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px',
                        padding: '10px 12px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px'
                      }}
                    >
                      <div
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '8px',
                          backgroundColor: '#0f172a',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 800,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        {item.step}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', marginBottom: '2px' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Personal Referral Link & Share Controls */}
                {logoutShareUrl && (
                  <div
                    style={{
                      padding: '12px',
                      backgroundColor: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      borderRadius: '12px',
                      marginBottom: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                      <Link2 style={{ width: '14px', height: '14px', color: '#059669' }} />
                      <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#065f46', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Your Personal Referral Link
                      </span>
                    </div>
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        padding: '8px 10px',
                        fontSize: '11.5px',
                        color: '#0f172a',
                        fontFamily: 'monospace',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        marginBottom: '10px'
                      }}
                      title={logoutShareUrl}
                    >
                      {logoutShareUrl}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleCopyLogoutShareLink();
                        }}
                        style={{
                          minHeight: '44px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid #059669',
                          backgroundColor: logoutShareCopied ? '#059669' : '#ffffff',
                          color: logoutShareCopied ? '#ffffff' : '#065f46',
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        {logoutShareCopied ? <Check style={{ width: '15px', height: '15px' }} /> : <Copy style={{ width: '15px', height: '15px' }} />}
                        {logoutShareCopied ? 'Copied' : 'Copy Link'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleNativeShareLogoutLink();
                        }}
                        style={{
                          minHeight: '44px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: '#0f172a',
                          color: '#ffffff',
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <Share2 style={{ width: '15px', height: '15px' }} />
                        Share Link
                      </button>
                    </div>
                  </div>
                )}

                {/* How to Skip Instruction + Skip Action */}
                <div
                  style={{
                    padding: '10px 12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    marginBottom: '12px',
                    fontSize: '11.5px',
                    color: '#475569',
                    lineHeight: 1.45
                  }}
                >
                  <strong style={{ color: '#0f172a' }}>How to skip:</strong> Tap <strong>Skip / Done</strong> below, tap <strong>Skip</strong> at the top right, or tap outside this card anytime.
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setLogoutSharePopupOpen(false);
                  }}
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    padding: '11px 16px',
                    backgroundColor: '#f1f5f9',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Skip / Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* REFERRAL 24H OVERDUE / 5-HOUR GRACE WARNING MODAL */}
      {referralSlaWarningModalOpen && (
        <div
          onClick={() => {
            playClickSound();
            setReferralSlaWarningModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(8px)',
            zIndex: 9997,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '24px 20px',
              border: '1px solid #fcd34d',
              boxShadow: '0 24px 56px rgba(15, 23, 42, 0.32)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#b45309' }}>
                Urgent Referral Action · {userProfile.warningCount || 0}/{MAX_REFERRAL_WARNINGS} Warnings
              </span>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setReferralSlaWarningModalOpen(false);
                }}
                style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#475569', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                aria-label="Close warning"
              >
                <X style={{ width: '15px', height: '15px' }} />
              </button>
            </div>
            <div style={{ width: '52px', height: '52px', borderRadius: '14px', backgroundColor: '#fffbeb', border: '1px solid #fcd34d', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '14px' }}>
              <AlertCircle style={{ width: '26px', height: '26px', color: '#b45309' }} />
            </div>
            <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px' }}>
              Respond Within 5 Hours to Keep Your Referrals
            </h3>
            <p style={{ fontSize: '13px', color: '#475569', lineHeight: 1.55, margin: '0 0 14px' }}>
              You have pending referral(s) waiting over <strong>24 hours</strong>. You now have a final <strong>5 hours</strong> to approve, reject, or freeze them. If you fail to respond in time, you will lose those referrals to <strong>{MAIN_ADMIN_DISPLAY_EMAIL}</strong> and receive a warning. <strong>3 warnings freeze your account.</strong>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {joinedReferrals
                .filter((r) => {
                  if (r.status !== 'pending' || r.routedToMainAdmin || !r.createdAt) return false;
                  const elapsed = nowTickMs - new Date(r.createdAt).getTime();
                  return elapsed >= REFERRAL_RESPONSE_WINDOW_MS && elapsed < REFERRAL_RESPONSE_WINDOW_MS + REFERRAL_WARNING_GRACE_MS;
                })
                .map((r) => {
                  const deadlineMs = r.warningDeadlineAt
                    ? new Date(r.warningDeadlineAt).getTime()
                    : new Date(r.createdAt).getTime() + REFERRAL_RESPONSE_WINDOW_MS + REFERRAL_WARNING_GRACE_MS;
                  return (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 12px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', fontSize: '12px' }}>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{r.referredName || r.referredEmail}</span>
                      <span style={{ fontWeight: 700, color: '#b45309', fontVariantNumeric: 'tabular-nums' }}>{formatSlaRemaining(deadlineMs - nowTickMs)} left</span>
                    </div>
                  );
                })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setReferralSlaWarningModalOpen(false);
                  setActiveTab('referrals');
                }}
                style={{ width: '100%', minHeight: '44px', padding: '11px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Respond to Referrals Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REFERRAL FORFEITED & WARNING / ACCOUNT FROZEN MODAL */}
      {referralSlaForfeitModalData && (
        <div
          onClick={() => {
            playClickSound();
            setReferralSlaForfeitModalData(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.76)',
            backdropFilter: 'blur(8px)',
            zIndex: 9998,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '24px 20px',
              border: '1px solid #fecaca',
              boxShadow: '0 24px 56px rgba(15, 23, 42, 0.35)'
            }}
          >
            <div style={{ width: '52px', height: '52px', borderRadius: '14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '14px' }}>
              {referralSlaForfeitModalData.isNowFrozen
                ? <Snowflake style={{ width: '26px', height: '26px', color: '#dc2626' }} />
                : <AlertCircle style={{ width: '26px', height: '26px', color: '#dc2626' }} />}
            </div>
            <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px' }}>
              {referralSlaForfeitModalData.isNowFrozen ? 'Account Frozen (3/3 Warnings)' : 'Referral Lost & Warning Issued'}
            </h3>
            <p style={{ fontSize: '13px', color: '#475569', lineHeight: 1.55, margin: '0 0 12px' }}>
              You failed to respond within 24 hours plus the 5-hour warning grace period. Your referral(s) ({referralSlaForfeitModalData.lostReferrals.join(', ')}) have been transferred to <strong>{MAIN_ADMIN_DISPLAY_EMAIL}</strong>.
            </p>
            <div style={{ padding: '12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', fontSize: '12.5px', color: '#991b1b', marginBottom: '16px', fontVariantNumeric: 'tabular-nums' }}>
              <strong>Warning Status:</strong> {referralSlaForfeitModalData.warningCount} / {MAX_REFERRAL_WARNINGS} Warnings
              {referralSlaForfeitModalData.isNowFrozen
                ? ` — Your account is now frozen and services have been taken offline until reviewed by ${MAIN_ADMIN_DISPLAY_NAME}.`
                : ' — Reaching 3 warnings will automatically freeze your account.'}
            </div>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setReferralSlaForfeitModalData(null);
              }}
              style={{ width: '100%', minHeight: '44px', padding: '11px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
            >
              Understood
            </button>
          </div>
        </div>
      )}

      {/* TERMS & CONDITIONS MODAL */}
      {termsModalOpen && (
        <div
          onClick={() => {
            playClickSound();
            setTermsModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.74)',
            backdropFilter: 'blur(8px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '480px',
              maxHeight: '88vh',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 24px 56px rgba(15, 23, 42, 0.34)'
            }}
          >
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '17px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Terms &amp; Conditions
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setTermsModalOpen(false);
                }}
                style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#475569', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                aria-label="Close Terms and Conditions"
              >
                <X style={{ width: '16px', height: '16px' }} />
              </button>
            </div>
            <div style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px', color: '#334155', lineHeight: 1.55 }}>
              <div>
                <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
                  1. Main Administrative Office
                </h4>
                <p style={{ margin: 0 }}>
                  <strong>{MAIN_ADMIN_DISPLAY_NAME}</strong> is the main administrative office for NewGiGs and receives and oversees referrals invited through users&apos; invite links across the platform.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
                  2. 24-Hour Referral Response Requirement
                </h4>
                <p style={{ margin: 0 }}>
                  When a new user registers and submits identity verification via your referral link, you must respond within <strong>24 hours</strong> by reviewing their documents and approving, rejecting, or freezing the referral.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
                  3. 5-Hour Warning &amp; Final Grace Period
                </h4>
                <p style={{ margin: 0 }}>
                  If you take longer than <strong>24 hours</strong> to respond to pending referrals, the app will warn you immediately and grant a final <strong>5 hours</strong> to respond.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
                  4. Referral Loss &amp; Warning Penalty
                </h4>
                <p style={{ margin: 0 }}>
                  If you fail to respond within the 5-hour grace window, you will automatically <strong>lose those referrals</strong>—which are reassigned directly to <strong>{MAIN_ADMIN_DISPLAY_EMAIL}</strong>—and you will receive an official <strong>warning</strong> on your account.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
                  5. Account Freeze at 3 Warnings
                </h4>
                <p style={{ margin: 0 }}>
                  If your account receives <strong>3 warnings</strong>, your account automatically <strong>freezes</strong>, pausing your profile and taking your services offline until reviewed and reinstated by <strong>{MAIN_ADMIN_DISPLAY_EMAIL}</strong>.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
                  6. Identity Verification &amp; Community Conduct
                </h4>
                <p style={{ margin: 0 }}>
                  All members must submit genuine live face selfies and valid identification. NewGiGs is 100% self-funded and takes zero commission from valid referral monthly subscriptions.
                </p>
              </div>
            </div>
            <div style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', fontSize: '12px' }}>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setTermsModalOpen(false);
                    navigateToRoute('/terms');
                  }}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '12px' }}
                >
                  Full Terms of Service &rarr;
                </button>
                <span style={{ color: '#cbd5e1' }}>•</span>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setTermsModalOpen(false);
                    navigateToRoute('/privacy');
                  }}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '12px' }}
                >
                  Privacy Policy &rarr;
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setTermsModalOpen(false);
                }}
                style={{ width: '100%', minHeight: '44px', padding: '11px 16px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS 4-DOT PHONE MAIN MENU IN CENTER OF THE APP */}
      {settingsModalOpen && (
        <div
          onClick={() => {
            playClickSound();
            setSettingsModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(8px)',
            zIndex: 2800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            animation: 'fadeIn 0.2s ease-out'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: '#ffffff',
              maxHeight: '84vh',
              borderRadius: '22px',
              border: '1px solid #e5e7eb',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 24px 50px rgba(15, 23, 42, 0.25)',
              animation: 'bounceIn 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
              boxSizing: 'border-box',
              overflow: 'hidden'
            }}
          >
            {/* Menu Header Bar */}
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ffffff', color: '#000000', flexShrink: 0 }}>
              {settingsSubView === 'grid' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <svg viewBox="0 0 24 24" style={{ width: '18px', height: '18px', fill: '#000000' }} aria-hidden="true">
                    <circle cx="7.5" cy="7.5" r="2.4" />
                    <circle cx="16.5" cy="7.5" r="2.4" />
                    <circle cx="7.5" cy="16.5" r="2.4" />
                    <circle cx="16.5" cy="16.5" r="2.4" />
                  </svg>
                  <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '13.5px', fontWeight: 700, color: '#000000' }}>
                    Settings
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSettingsSubView('grid');
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '5px 10px', color: '#000000', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  <ChevronLeft style={{ width: '14px', height: '14px' }} />
                  Back
                </button>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setActiveFeatureInfo('settings');
                  }}
                  style={{ width: '30px', height: '30px', borderRadius: '8px', border: 'none', backgroundColor: '#f1f5f9', color: '#000000', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  title="About Settings"
                  aria-label="About Settings feature"
                >
                  <Info style={{ width: '15px', height: '15px' }} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSettingsModalOpen(false);
                  }}
                  style={{ width: '30px', height: '30px', borderRadius: '8px', border: 'none', backgroundColor: '#f1f5f9', color: '#000000', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  title="Close"
                  aria-label="Close Settings"
                >
                  <X style={{ width: '15px', height: '15px' }} />
                </button>
              </div>
            </div>

            {/* Menu Content View */}
            <div style={{ flex: 1, overflowY: 'auto', boxSizing: 'border-box', backgroundColor: '#ffffff' }}>
              {settingsSubView === 'grid' ? (
                <div style={{ padding: '18px 14px 20px 14px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px 8px', justifyItems: 'center' }}>
                  {/* 1. Sounds */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSettingsSubView('sounds');
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                      {soundEnabled ? (
                        <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                          <path d="M4 9.5h3.5L13 5v14l-5.5-4.5H4c-.6 0-1-.4-1-1v-3c0-.6.4-1 1-1z" fill="#000000" />
                          <path d="M16 8.5c1.3 1.9 1.3 5.1 0 7M18.8 6c2.2 3.3 2.2 8.7 0 12" stroke="#3f3f46" strokeWidth="2.1" strokeLinecap="round" fill="none" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                          <path d="M4 9.5h3.5L13 5v14l-5.5-4.5H4c-.6 0-1-.4-1-1v-3c0-.6.4-1 1-1z" fill="#d4d4d8" />
                          <path d="M16 9l5 6M21 9l-5 6" stroke="#000000" strokeWidth="2.2" strokeLinecap="round" />
                        </svg>
                      )}
                    </div>
                    <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Sounds</span>
                  </button>

                  {/* 2. Notifications */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSettingsSubView('notifications');
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                      <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block', animation: isBellDancing ? 'bellDance 0.9s ease-in-out infinite' : 'none', transformOrigin: 'top center' }} aria-hidden="true">
                        <path d="M9.5 18.5a2.5 2.5 0 0 0 5 0h-5z" fill="#3f3f46" />
                        <path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.8L4.8 16c-.3.6.1 1.3.8 1.3h12.8c.7 0 1.1-.7.8-1.3l-1.7-3.2V9A5.5 5.5 0 0 0 12 3.5z" fill={notificationsEnabled ? '#000000' : '#d4d4d8'} />
                      </svg>
                    </div>
                    <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Notifications</span>
                  </button>

                  {/* 3. Currency */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSettingsSubView('currency');
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                      <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                        <circle cx="14.5" cy="9.5" r="5.5" fill="#d4d4d8" />
                        <circle cx="9.5" cy="14" r="5.8" fill="#000000" />
                        <circle cx="9.5" cy="14" r="2.2" fill="#ffffff" />
                      </svg>
                    </div>
                    <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Currency ({activeCurrency.code})</span>
                  </button>

                  {/* 4. Account */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSettingsSubView('account');
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                      <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                        <circle cx="12" cy="12" r="9.5" fill="#d4d4d8" />
                        <circle cx="12" cy="9.2" r="3.2" fill="#000000" />
                        <path d="M6.4 18.2c.9-2.5 3.1-3.9 5.6-3.9s4.7 1.4 5.6 3.9c-1.5 1.4-3.5 2.3-5.6 2.3s-4.1-.9-5.6-2.3z" fill="#000000" />
                      </svg>
                    </div>
                    <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Account</span>
                  </button>

                  {/* 5. Trust Board */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setShowTrustBoard(true);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                      <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                        <path d="M12 2.8l7.5 3v5.4c0 4.8-3.2 8.7-7.5 10-4.3-1.3-7.5-5.2-7.5-10V5.8l7.5-3z" fill="#d4d4d8" />
                        <path d="M12 2.8v18.4c-4.3-1.3-7.5-5.2-7.5-10V5.8l7.5-3z" fill="#000000" />
                        <path d="M9 12.2l2 2 4-4.2" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      </svg>
                    </div>
                    <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Trust Board</span>
                  </button>

                  {/* 6. About App */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setActiveFeatureInfo('settings');
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                      <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                        <circle cx="12" cy="12" r="9.5" fill="#d4d4d8" />
                        <circle cx="12" cy="12" r="7.2" fill="#000000" />
                        <circle cx="12" cy="8.4" r="1.15" fill="#ffffff" />
                        <rect x="11" y="10.8" width="2" height="5.2" rx="1" fill="#ffffff" />
                      </svg>
                    </div>
                    <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>About App</span>
                  </button>

                  {/* 7. Log Out / Sign In */}
                  {(currentUid || auth.currentUser) ? (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleSignOut();
                      }}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                        <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                          <path d="M5 4h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#d4d4d8" />
                          <path d="M11 12h9.2m-3.2-3.2L20.5 12 17 15.2" stroke="#000000" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                      </div>
                      <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Log Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setSettingsModalOpen(false);
                        setActiveTab('profile');
                      }}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', width: '100%' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 16px', borderRadius: '12px', backgroundColor: '#f1f5f9' }}>
                        <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                          <path d="M8 10V7.5a4 4 0 0 1 8 0V10" stroke="#3f3f46" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                          <rect x="5" y="10" width="14" height="10.5" rx="2.5" fill="#000000" />
                          <circle cx="12" cy="15.2" r="1.4" fill="#ffffff" />
                        </svg>
                      </div>
                      <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: '#000000', textAlign: 'center', lineHeight: 1.15 }}>Sign In</span>
                    </button>
                  )}
                </div>
              ) : settingsSubView === 'sounds' ? (
                /* SOUNDS SUB-VIEW */
                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#dbeafe', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {soundEnabled ? <Volume2 style={{ width: '14px', height: '14px' }} /> : <VolumeX style={{ width: '14px', height: '14px' }} />}
                    </div>
                    <div>
                      <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Icon Feature Sounds</h3>
                      <p style={{ fontSize: '10px', color: '#2563eb', margin: 0 }}>Audio feedback on taps and buttons</p>
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Click &amp; Tap Audio</div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>Play audio on clicking icon features</div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleSound}
                        style={{
                          position: 'relative',
                          width: '46px',
                          height: '26px',
                          borderRadius: '9999px',
                          backgroundColor: soundEnabled ? '#2563eb' : '#cbd5e1',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'background-color 0.2s',
                          padding: 0,
                          outline: 'none',
                          flexShrink: 0
                        }}
                        title={soundEnabled ? 'Turn sound off' : 'Turn sound on'}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            top: '3px',
                            left: soundEnabled ? '23px' : '3px',
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            transition: 'left 0.2s'
                          }}
                        />
                      </button>
                    </div>
                    <div style={{ paddingTop: '8px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b' }}>
                      <span>Status:</span>
                      <strong style={{ color: soundEnabled ? '#059669' : '#64748b' }}>
                        {soundEnabled ? '🔊 Sound Enabled' : '🔇 Muted'}
                      </strong>
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Hire &amp; GiG Application Bell</div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>
                          {gigBellSoundEnabled ? '🔔 Loud realistic bell rings on new requests' : '🔕 Bell sound turned off'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleGigBellSound}
                        style={{
                          position: 'relative',
                          width: '46px',
                          height: '26px',
                          borderRadius: '9999px',
                          backgroundColor: gigBellSoundEnabled ? '#059669' : '#cbd5e1',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'background-color 0.2s',
                          padding: 0,
                          outline: 'none',
                          flexShrink: 0
                        }}
                        title={gigBellSoundEnabled ? 'Turn hire & GiG bell off' : 'Turn hire & GiG bell on'}
                        aria-label={gigBellSoundEnabled ? 'Turn hire and GiG bell off' : 'Turn hire and GiG bell on'}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            top: '3px',
                            left: gigBellSoundEnabled ? '23px' : '3px',
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            transition: 'left 0.2s'
                          }}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              ) : settingsSubView === 'notifications' ? (
                /* NOTIFICATIONS SUB-VIEW */
                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Bell style={{ width: '14px', height: '14px' }} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Notifications</h3>
                      <p style={{ fontSize: '10px', color: '#d97706', margin: 0 }}>Service &amp; market item post alerts</p>
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>Enable Alerts</div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>Receive latest service &amp; item posts</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleToggleNotifications(!notificationsEnabled);
                        }}
                        style={{
                          position: 'relative',
                          width: '46px',
                          height: '26px',
                          borderRadius: '9999px',
                          backgroundColor: notificationsEnabled ? '#f59e0b' : '#cbd5e1',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'background-color 0.2s',
                          padding: 0,
                          outline: 'none',
                          flexShrink: 0
                        }}
                        title={notificationsEnabled ? 'Turn notifications off' : 'Turn notifications on'}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            top: '3px',
                            left: notificationsEnabled ? '23px' : '3px',
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            transition: 'left 0.2s'
                          }}
                        />
                      </button>
                    </div>

                    {notificationsEnabled && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleToggleNotifyServices(!notifyServicesEnabled);
                          }}
                          style={{
                            flex: 1,
                            padding: '7px 6px',
                            borderRadius: '8px',
                            border: notifyServicesEnabled ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                            backgroundColor: notifyServicesEnabled ? '#eff6ff' : '#ffffff',
                            color: notifyServicesEnabled ? '#1d4ed8' : '#64748b',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px'
                          }}
                        >
                          <CheckCircle2 style={{ width: '12px', height: '12px', opacity: notifyServicesEnabled ? 1 : 0.35 }} />
                          Services
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleToggleNotifyItems(!notifyItemsEnabled);
                          }}
                          style={{
                            flex: 1,
                            padding: '7px 6px',
                            borderRadius: '8px',
                            border: notifyItemsEnabled ? '1.5px solid #059669' : '1px solid #cbd5e1',
                            backgroundColor: notifyItemsEnabled ? '#ecfdf5' : '#ffffff',
                            color: notifyItemsEnabled ? '#047857' : '#64748b',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px'
                          }}
                        >
                          <CheckCircle2 style={{ width: '12px', height: '12px', opacity: notifyItemsEnabled ? 1 : 0.35 }} />
                          Items
                        </button>
                      </div>
                    )}

                    <div style={{ paddingTop: '8px', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>Notification Bell Sound</div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>
                          {notificationSoundEnabled ? '🔔 Chime plays on alerts' : '🔕 Bell sound muted'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleNotificationSound}
                        style={{
                          position: 'relative',
                          width: '44px',
                          height: '24px',
                          borderRadius: '9999px',
                          backgroundColor: notificationSoundEnabled ? '#059669' : '#cbd5e1',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'background-color 0.2s',
                          padding: 0,
                          outline: 'none',
                          flexShrink: 0
                        }}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            top: '3px',
                            left: notificationSoundEnabled ? '22px' : '3px',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            transition: 'left 0.2s'
                          }}
                        />
                      </button>
                    </div>

                    <div style={{ paddingTop: '8px', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>Hire &amp; GiG Application Bell</div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>
                          {gigBellSoundEnabled ? '🔔 Loud realistic bell rings on new requests' : '🔕 Bell sound turned off'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleGigBellSound}
                        style={{
                          position: 'relative',
                          width: '44px',
                          height: '24px',
                          borderRadius: '9999px',
                          backgroundColor: gigBellSoundEnabled ? '#059669' : '#cbd5e1',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'background-color 0.2s',
                          padding: 0,
                          outline: 'none',
                          flexShrink: 0
                        }}
                        title={gigBellSoundEnabled ? 'Turn hire & GiG bell off' : 'Turn hire & GiG bell on'}
                        aria-label={gigBellSoundEnabled ? 'Turn hire and GiG bell off' : 'Turn hire and GiG bell on'}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            top: '3px',
                            left: gigBellSoundEnabled ? '22px' : '3px',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            transition: 'left 0.2s'
                          }}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              ) : settingsSubView === 'currency' ? (
                /* COUNTRY & CURRENCY SUB-VIEW */
                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Coins style={{ width: '14px', height: '14px' }} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Country &amp; Currency</h3>
                      <p style={{ fontSize: '10px', color: '#059669', margin: 0 }}>Active: {activeCurrency.code} ({activeCurrency.symbol})</p>
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#475569' }}>
                      Selected: <strong style={{ color: '#0f172a' }}>{activeCurrency.countryName}</strong> ({activeCurrency.name})
                    </div>
                    <select
                      value={activeCurrency.countryCode}
                      onChange={(e) => {
                        playClickSound();
                        const chosen = COUNTRY_CURRENCY_MAP[e.target.value];
                        if (chosen) {
                          applyDetectedCountry(chosen.countryCode, chosen.countryName, true);
                        }
                      }}
                      aria-label="Select country currency"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: 600, backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                    >
                      {Object.values(COUNTRY_CURRENCY_MAP)
                        .slice()
                        .sort((a, b) => a.countryName.localeCompare(b.countryName))
                        .map((c) => (
                          <option key={c.countryCode} value={c.countryCode}>
                            {c.countryName} — {c.code} ({c.symbol})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={isDetectingCountry}
                      onClick={() => {
                        playClickSound();
                        handleAutoDetectCountryCurrency();
                      }}
                      style={{ width: '100%', backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '8px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                    >
                      {isDetectingCountry ? <Loader2 style={{ width: '13px', height: '13px', animation: 'spin 1s linear infinite' }} /> : <Compass style={{ width: '13px', height: '13px' }} />}
                      Auto-Detect via GPS
                    </button>
                  </div>
                </div>
              ) : (
                /* ACCOUNT & VERIFICATION SUB-VIEW */
                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '8px', backgroundColor: '#e0e7ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <UserIcon style={{ width: '14px', height: '14px' }} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', margin: 0 }}>Account &amp; Verification</h3>
                      <p style={{ fontSize: '10px', color: '#4f46e5', margin: 0 }}>Identity &amp; session management</p>
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ color: '#64748b', fontSize: '10px' }}>Account Email</span>
                      <strong style={{ color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {isMainAdmin ? MAIN_ADMIN_DISPLAY_NAME : (userProfile.email || auth.currentUser?.email || 'Not signed in')}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                      <span style={{ color: '#64748b', fontSize: '11px' }}>Status:</span>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        backgroundColor: userProfile.accountDisabled ? '#fef3c7' : userProfile.isVerified ? '#d1fae5' : '#fef3c7',
                        color: userProfile.accountDisabled ? '#b45309' : userProfile.isVerified ? '#059669' : '#b45309'
                      }}>
                        {userProfile.accountDisabled
                          ? '⏸ Account Disabled'
                          : userProfile.isVerified
                            ? '✓ Verified Account'
                            : 'Pending Verification'}
                      </span>
                    </div>
                    {userProfile.isVerified && !userProfile.accountDisabled && (
                      <p style={{ margin: '2px 0 0 0', fontSize: '10px', color: '#64748b', lineHeight: 1.4 }}>
                        Your verified profile is active. You can disable or re-enable your account anytime.
                      </p>
                    )}

                    {(currentUid || auth.currentUser) && (
                      <div style={{ marginTop: '6px', paddingTop: '8px', borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {userProfile.accountDisabled ? (
                          <button
                            type="button"
                            disabled={isUpdatingAccountStatus}
                            onClick={() => {
                              playClickSound();
                              handleToggleAccountDisabled(false);
                            }}
                            style={{
                              width: '100%',
                              padding: '9px 12px',
                              backgroundColor: '#059669',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '10px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: isUpdatingAccountStatus ? 'wait' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px'
                            }}
                          >
                            <Power style={{ width: '14px', height: '14px' }} />
                            {isUpdatingAccountStatus ? 'Enabling...' : 'Enable Account'}
                          </button>
                        ) : confirmDisableAccount ? (
                          <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '10px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#92400e', lineHeight: 1.35 }}>
                              Disable your account? Your services will pause until you re-enable anytime.
                            </div>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  setConfirmDisableAccount(false);
                                }}
                                style={{ flex: 1, padding: '6px', backgroundColor: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isUpdatingAccountStatus}
                                onClick={() => {
                                  playClickSound();
                                  handleToggleAccountDisabled(true);
                                }}
                                style={{ flex: 1, padding: '6px', backgroundColor: '#d97706', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: isUpdatingAccountStatus ? 'wait' : 'pointer' }}
                              >
                                {isUpdatingAccountStatus ? 'Saving...' : 'Confirm'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setConfirmDisableAccount(true);
                            }}
                            style={{
                              width: '100%',
                              padding: '9px 12px',
                              backgroundColor: '#fef3c7',
                              color: '#b45309',
                              border: '1px solid #fcd34d',
                              borderRadius: '10px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px'
                            }}
                          >
                            <Power style={{ width: '14px', height: '14px' }} /> Disable Account
                          </button>
                        )}
                      </div>
                    )}

                    {(currentUid || auth.currentUser) ? (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleSignOut();
                        }}
                        style={{
                          marginTop: '4px',
                          width: '100%',
                          padding: '9px 12px',
                          backgroundColor: '#fee2e2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          borderRadius: '10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <LogOut style={{ width: '15px', height: '15px' }} /> Log Out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setSettingsModalOpen(false);
                          setActiveTab('profile');
                        }}
                        style={{
                          marginTop: '6px',
                          width: '100%',
                          padding: '9px 12px',
                          backgroundColor: '#eff6ff',
                          color: '#2563eb',
                          border: '1px solid #bfdbfe',
                          borderRadius: '10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <Lock style={{ width: '14px', height: '14px' }} /> Register / Sign In
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Settings Phone Menu Footer */}
            <div style={{ padding: '10px 14px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10.5px' }}>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSettingsModalOpen(false);
                    navigateToRoute('/terms');
                  }}
                  style={{ background: 'none', border: 'none', color: '#475569', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '10.5px' }}
                >
                  Terms
                </button>
                <span style={{ color: '#cbd5e1' }}>•</span>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSettingsModalOpen(false);
                    navigateToRoute('/privacy');
                  }}
                  style={{ background: 'none', border: 'none', color: '#475569', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '10.5px' }}
                >
                  Privacy
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSettingsModalOpen(false);
                }}
                style={{ padding: '5px 12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', fontSize: '10px', fontWeight: 700, cursor: 'pointer' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WAITING FOR SERVICE ACCEPTANCE CIRCLE LOADING MODAL */}
      {waitingForAccept && hiredService && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 2850, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box' }}>
            {/* Circular Loading Spinner Ring around Service Avatar */}
            <div style={{ position: 'relative', width: '96px', height: '96px', margin: '0 auto 20px auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '4px solid #dbeafe', borderTopColor: '#2563eb', animation: 'spin 1s linear infinite' }} />
              {(() => {
                const isOwnHiredSvc = Boolean(hiredService.userId && hiredService.userId === (currentUid || auth.currentUser?.uid));
                const effectiveHiredLogo = (isOwnHiredSvc && userProfile.selfieUrl) ? userProfile.selfieUrl : hiredService.providerLogo;
                const isHiredVerified = isOwnerVerifiedBadge(hiredService.userId, hiredService.providerVerified);
                return (
                  <div style={{ position: 'relative', width: '74px', height: '74px' }}>
                    {effectiveHiredLogo ? (
                      <img src={effectiveHiredLogo} alt="Service" style={{ width: '74px', height: '74px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #ffffff', display: 'block' }} />
                    ) : (
                      <div style={{ width: '74px', height: '74px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '22px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {hiredService.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    {isHiredVerified && renderGreenVerifiedBadge(22, -2)}
                  </div>
                );
              })()}
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>
              {activeHireRequest?.requestKind === 'gig_application' ? 'Application Sent!' : 'Request Sent!'}
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Waiting for <strong>{hiredService.name}</strong> ({hiredService.trade}) to accept your {activeHireRequest?.requestKind === 'gig_application' ? 'GiG application' : 'hire request'}...
            </p>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleOpenCancelModal();
              }}
              style={{ width: '100%', padding: '11px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
            >
              {activeHireRequest?.requestKind === 'gig_application' ? 'Cancel Application' : 'Cancel Request'}
            </button>
          </div>
        </div>
      )}

      {/* INCOMING HIRE REQUEST MODAL (Shown to Service Provider) */}
      {incomingHireRequest && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', zIndex: 2950, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '400px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.45s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ position: 'relative', width: '76px', height: '76px', margin: '0 auto 14px auto' }}>
              {incomingHireRequest.clientSelfieUrl ? (
                <img src={incomingHireRequest.clientSelfieUrl} alt="Client" style={{ width: '76px', height: '76px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', display: 'block', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }} />
              ) : (
                <div style={{ width: '76px', height: '76px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Briefcase style={{ width: '32px', height: '32px' }} />
                </div>
              )}
              {isOwnerVerifiedBadge(incomingHireRequest.clientId) && renderGreenVerifiedBadge(22, -1)}
            </div>

            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fcd34d', fontSize: '11px', fontWeight: 700, padding: '4px 11px', borderRadius: '9999px', marginBottom: '8px' }}>
              <Bell style={{ width: '13px', height: '13px', animation: 'bellDance 0.9s ease-in-out infinite', transformOrigin: 'top center' }} />
              {incomingHireRequest.requestKind === 'gig_application' ? 'New GiG Application' : 'New GiG Hire Request'}
            </span>
            <h3 style={{ fontSize: '19px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              {incomingHireRequest.requestKind === 'gig_application'
                ? `${incomingHireRequest.clientName} applied to your GiG!`
                : `${incomingHireRequest.clientName} wants to hire you!`}
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
              {incomingHireRequest.requestKind === 'gig_application'
                ? "Accept to open GiGs road navigation to the applicant's location."
                : "Accept to open GiGs road navigation to the user's destination."}
            </p>

            <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '20px', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>{incomingHireRequest.requestKind === 'gig_application' ? 'GiG:' : 'Service:'}</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{incomingHireRequest.serviceTrade || incomingHireRequest.serviceName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Destination:</span>
                <span style={{ fontWeight: 600, color: '#2563eb', textAlign: 'right' }}>{incomingHireRequest.destination}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleDeclineRequest(incomingHireRequest);
                }}
                style={{ flex: 1, padding: '12px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleServiceAcceptRequest(incomingHireRequest);
                }}
                style={{ flex: 1.4, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(5, 150, 105, 0.35)' }}
              >
                Accept & Navigate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL NAVIGATION MODAL WITH REASON SUGGESTIONS */}
      {cancelModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 2980, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle style={{ width: '20px', height: '20px', color: '#dc2626' }} /> Cancel Navigation
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCancelModalOpen(false);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 14px 0', lineHeight: 1.5 }}>
              You must provide a reason so the other party is notified. Select a suggestion or write your own:
            </p>

            {/* Reason Suggestions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              {(activeHireRequest?.clientId === (currentUid || auth.currentUser?.uid) ? CLIENT_CANCEL_SUGGESTIONS : SERVICE_CANCEL_SUGGESTIONS).map((reason) => {
                const isSelected = selectedCancelReason === reason && !customCancelReason.trim();
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSelectedCancelReason(reason);
                      setCustomCancelReason('');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #dc2626' : '1px solid #e2e8f0',
                      backgroundColor: isSelected ? '#fef2f2' : '#f8fafc',
                      color: isSelected ? '#b91c1c' : '#1e293b',
                      fontSize: '12px',
                      fontWeight: isSelected ? 700 : 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>{reason}</span>
                    {isSelected && <Check style={{ width: '14px', height: '14px', color: '#dc2626' }} />}
                  </button>
                );
              })}
            </div>

            {/* Custom Reason Input */}
            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Or write a custom reason</label>
              <input
                type="text"
                value={customCancelReason}
                onChange={(e) => setCustomCancelReason(e.target.value)}
                placeholder="Type reason here..."
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCancelModalOpen(false);
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleConfirmCancelNavigation();
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)' }}
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCELLATION REASON NOTIFICATION ALERT MODAL */}
      {cancellationAlert && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 3050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box' }}>
            <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <AlertCircle style={{ width: '32px', height: '32px' }} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>
              Navigation Cancelled
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 14px 0' }}>
              Cancelled by <strong>{cancellationAlert.cancelledBy}</strong>
            </p>
            <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px', marginBottom: '20px', fontSize: '13px', color: '#991b1b', fontWeight: 600 }}>
              Reason: "{cancellationAlert.reason}"
            </div>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setCancellationAlert(null);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* GIG COMPLETED & STAR RATING MODAL (USER ONLY) */}
      {ratingModalOpen && activeHireRequest && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 2990, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '400px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <Star style={{ width: '32px', height: '32px', fill: '#f59e0b', color: '#f59e0b' }} />
            </div>
            <h3 style={{ fontSize: '19px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              GiG Completed! Rate Service
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
              How was your experience with <strong>{activeHireRequest.serviceName}</strong>? Your star rating will be shown in Seekers.
            </p>

            {/* Interactive 5-Star Selector */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: '10px' }}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= (hoverRating || selectedRating);
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => {
                      playClickSound();
                      setSelectedRating(star);
                    }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', transform: active ? 'scale(1.12)' : 'scale(1)', transition: 'transform 0.15s' }}
                  >
                    <Star style={{ width: '34px', height: '34px', fill: active ? '#f59e0b' : 'transparent', color: active ? '#f59e0b' : '#cbd5e1' }} />
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#b45309', marginBottom: '16px' }}>
              {selectedRating} / 5 Stars
            </div>

            <textarea
              value={ratingFeedback}
              onChange={(e) => setRatingFeedback(e.target.value)}
              placeholder="Share a quick comment (optional)..."
              rows={2}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box', marginBottom: '18px', resize: 'none' }}
            />

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setRatingModalOpen(false);
                }}
                style={{ flex: 1, padding: '12px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleCompleteGigAndRate();
                }}
                style={{ flex: 1.5, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)' }}
              >
                Submit Rating
              </button>
            </div>
          </div>
        </div>
      )}

      {/* THANK USER POP-UP ANIMATION MODAL */}
      {thankUserModalOpen && thankUserData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 3100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ width: '70px', height: '70px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
              <ThumbsUp style={{ width: '34px', height: '34px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginBottom: '12px' }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  style={{
                    width: '22px',
                    height: '22px',
                    fill: s <= thankUserData.rating ? '#f59e0b' : 'transparent',
                    color: s <= thankUserData.rating ? '#f59e0b' : '#cbd5e1',
                    animation: s <= thankUserData.rating ? `starPop 0.45s ease-out ${s * 0.08}s both` : 'none'
                  }}
                />
              ))}
            </div>

            <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Thank You! <Sparkles style={{ width: '20px', height: '20px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 24px 0', lineHeight: 1.5 }}>
              Thank you for using <strong>{thankUserData.serviceName}</strong> and rating their service {thankUserData.rating} out of 5 stars! Your rating is now live in Seekers.
            </p>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setThankUserModalOpen(false);
                setThankUserData(null);
                setActiveTab('seekers');
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* SERVICE PROVIDER CONGRATULATIONS POP-UP ANIMATION MODAL */}
      {serviceCongratModalOpen && serviceCongratData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', zIndex: 3150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '390px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ width: '74px', height: '74px', borderRadius: '50%', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto', boxShadow: '0 8px 24px rgba(245, 158, 11, 0.3)' }}>
              <Trophy style={{ width: '38px', height: '38px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginBottom: '12px' }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  style={{
                    width: '24px',
                    height: '24px',
                    fill: s <= serviceCongratData.rating ? '#f59e0b' : 'transparent',
                    color: s <= serviceCongratData.rating ? '#f59e0b' : '#cbd5e1',
                    animation: s <= serviceCongratData.rating ? `starPop 0.45s ease-out ${s * 0.08}s both` : 'none'
                  }}
                />
              ))}
            </div>

            <h3 style={{ fontSize: '21px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Congratulations! <Award style={{ width: '22px', height: '22px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 14px 0', lineHeight: 1.5 }}>
              You completed a GiG for <strong>{serviceCongratData.clientName}</strong> and received a <strong>{serviceCongratData.rating}-star rating</strong>! It is now visible on your service in Seekers.
            </p>
            {serviceCongratData.comment && (
              <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '10px 12px', marginBottom: '18px', fontSize: '12px', color: '#78350f', fontStyle: 'italic' }}>
                "{serviceCongratData.comment}"
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setServiceCongratModalOpen(false);
                setServiceCongratData(null);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)' }}
            >
              Awesome!
            </button>
          </div>
        </div>
      )}

      {/* MARKET ITEM FULL BOARD MODAL */}
      {selectedMarketListing && (() => {
        const boardItem = marketListings.find(m => m.id === selectedMarketListing.id) || selectedMarketListing;
        const isOwner = Boolean(boardItem.userId && boardItem.userId === (currentUid || auth.currentUser?.uid));
        const boardImages = boardItem.images || [];
        return (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 2550, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '470px', padding: '28px 24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)', position: 'relative', textAlign: 'center', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedMarketListing(null);
                }}
                style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>

              {(() => {
                const effectiveBoardSellerLogo = (isOwner && userProfile.selfieUrl) ? userProfile.selfieUrl : boardItem.providerLogo;
                const isBoardSellerVerified = isOwnerVerifiedBadge(boardItem.userId, boardItem.providerVerified);
                return (
                  <div style={{ position: 'relative', width: '72px', height: '72px', margin: '0 auto 12px auto' }}>
                    {effectiveBoardSellerLogo ? (
                      <img src={effectiveBoardSellerLogo} alt="Seller" style={{ width: '72px', height: '72px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #059669', display: 'block' }} />
                    ) : (
                      <div style={{ width: '72px', height: '72px', borderRadius: '50%', backgroundColor: '#059669', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ShoppingBag style={{ width: '32px', height: '32px' }} />
                      </div>
                    )}
                    {isBoardSellerVerified && renderGreenVerifiedBadge(22, -1)}
                  </div>
                );
              })()}

              <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>{boardItem.title}</h3>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <span style={{ backgroundColor: '#d1fae5', color: '#047857', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px', textTransform: 'uppercase' }}>
                  Item for Sale
                </span>
                <span style={{ backgroundColor: '#f1f5f9', color: '#334155', fontSize: '12px', fontWeight: 600, padding: '3px 10px', borderRadius: '9999px' }}>
                  {boardItem.category}
                </span>
                {boardItem.priceOrReward && (
                  <span style={{ backgroundColor: '#fef3c7', color: '#b45309', fontSize: '12px', fontWeight: 800, padding: '3px 10px', borderRadius: '9999px' }}>
                    {formatPriceWithCurrencySymbol(boardItem.priceOrReward, activeCurrency, boardItem.currencyCode)}
                  </span>
                )}
              </div>

              {/* Interactive Item Photo Slideshow */}
              {boardImages.length > 0 && (() => {
                const safeIdx = boardSlideIndex % boardImages.length;
                const boardPriceText = boardItem.priceOrReward
                  ? formatPriceWithCurrencySymbol(boardItem.priceOrReward, activeCurrency, boardItem.currencyCode)
                  : undefined;
                return (
                  <div style={{ marginBottom: '14px' }}>
                    <div style={{ position: 'relative', width: '100%', height: '220px', borderRadius: '14px', overflow: 'hidden', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                      {boardImages.slice(0, 4).map((imgSrc, idx) => (
                        <img
                          key={idx}
                          src={imgSrc}
                          alt={`${boardItem.title} image ${idx + 1}`}
                          onClick={() => {
                            playClickSound();
                            openFullScreenItemImages(boardImages.slice(0, 4), safeIdx, boardItem.title, boardPriceText);
                          }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            opacity: idx === safeIdx ? 1 : 0,
                            transition: 'opacity 0.4s ease',
                            cursor: 'zoom-in',
                            pointerEvents: idx === safeIdx ? 'auto' : 'none'
                          }}
                        />
                      ))}

                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          openFullScreenItemImages(boardImages.slice(0, 4), safeIdx, boardItem.title, boardPriceText);
                        }}
                        style={{ position: 'absolute', top: '8px', right: '8px', width: '30px', height: '30px', borderRadius: '8px', backgroundColor: 'rgba(15, 23, 42, 0.7)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                        title="View Full Screen"
                        aria-label="View item image full screen"
                      >
                        <Maximize2 style={{ width: '15px', height: '15px' }} />
                      </button>

                      {boardImages.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setBoardSlideIndex((safeIdx - 1 + boardImages.length) % boardImages.length);
                            }}
                            style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.68)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                            aria-label="Previous image"
                          >
                            <ChevronLeft style={{ width: '18px', height: '18px' }} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setBoardSlideIndex((safeIdx + 1) % boardImages.length);
                            }}
                            style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.68)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                            aria-label="Next image"
                          >
                            <ChevronRight style={{ width: '18px', height: '18px' }} />
                          </button>
                          <div style={{ position: 'absolute', bottom: '8px', right: '8px', backgroundColor: 'rgba(15, 23, 42, 0.72)', color: '#ffffff', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', zIndex: 2 }}>
                            {safeIdx + 1} / {boardImages.length}
                          </div>
                        </>
                      )}
                    </div>

                    {boardImages.length > 1 && (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '8px' }}>
                        {boardImages.slice(0, 4).map((thumbSrc, idx) => (
                          <img
                            key={idx}
                            src={thumbSrc}
                            alt={`Slide thumbnail ${idx + 1}`}
                            onClick={() => {
                              playClickSound();
                              setBoardSlideIndex(idx);
                            }}
                            style={{
                              width: '50px',
                              height: '40px',
                              objectFit: 'cover',
                              borderRadius: '8px',
                              border: idx === safeIdx ? '2.5px solid #059669' : '1px solid #cbd5e1',
                              opacity: idx === safeIdx ? 1 : 0.6,
                              cursor: 'pointer'
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '12px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>Details</div>
                <p style={{ fontSize: '13px', color: '#1e293b', margin: 0, lineHeight: 1.5 }}>{boardItem.description}</p>
              </div>

              <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '14px', border: '1px solid #e2e8f0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px', fontSize: '13px' }}>
                {boardItem.providerName && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                    <span style={{ color: '#64748b' }}>Seller:</span>
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>{boardItem.providerName}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                  <span style={{ color: '#64748b' }}>Location:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{boardItem.location}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                  <span style={{ color: '#64748b' }}>Contact:</span>
                  <span style={{ fontWeight: 700, color: '#059669' }}>{boardItem.contact}</span>
                </div>
              </div>

              {!isOwner && (
                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleOpenMarketActionModal(boardItem, 'viewing');
                    }}
                    style={{ flex: 1, padding: '11px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Calendar style={{ width: '16px', height: '16px' }} /> Arrange Viewing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleOpenMarketActionModal(boardItem, 'buy');
                    }}
                    style={{ flex: 1, padding: '11px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)' }}
                  >
                    <ShoppingBag style={{ width: '16px', height: '16px' }} /> Buy Item
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleViewListingOnMap(boardItem);
                }}
                style={{ width: '100%', padding: '11px', backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <MapPin style={{ width: '16px', height: '16px' }} /> View Listing Slideshow on Map
              </button>

              {isOwner && (
                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setPurchasedItemRemovalModal({
                        listingId: boardItem.id,
                        itemTitle: boardItem.title,
                        image: boardItem.images?.[0],
                        price: boardItem.priceOrReward
                      });
                    }}
                    style={{ flex: 1, padding: '10px', backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <CheckCircle2 style={{ width: '14px', height: '14px' }} /> Mark Purchased
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleOpenEditMarketListing(boardItem);
                    }}
                    style={{ flex: 1, padding: '10px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Edit3 style={{ width: '14px', height: '14px' }} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setMarketListingToDelete(boardItem);
                    }}
                    style={{ flex: 1, padding: '10px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Trash2 style={{ width: '14px', height: '14px' }} /> Delete
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedMarketListing(null);
                }}
                style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}

      {/* ARRANGE VIEWING / BUY ITEM REQUEST MODAL */}
      {marketRequestModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(7px)', zIndex: 2880, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '430px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box', position: 'relative' }}>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setMarketRequestModal(null);
              }}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
            >
              <X style={{ width: '20px', height: '20px' }} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '14px', backgroundColor: marketRequestModal.mode === 'viewing' ? '#dbeafe' : '#d1fae5', color: marketRequestModal.mode === 'viewing' ? '#2563eb' : '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {marketRequestModal.mode === 'viewing' ? <Calendar style={{ width: '24px', height: '24px' }} /> : <ShoppingBag style={{ width: '24px', height: '24px' }} />}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h3 style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  {marketRequestModal.mode === 'viewing' ? 'Arrange Item Viewing' : 'Request to Buy Item'}
                </h3>
                <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {marketRequestModal.item.title}
                  {marketRequestModal.item.priceOrReward ? ` • ${formatPriceWithCurrencySymbol(marketRequestModal.item.priceOrReward, activeCurrency, marketRequestModal.item.currencyCode)}` : ''}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitMarketRequest} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {marketRequestModal.mode === 'viewing' && (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Preferred Viewing Day &amp; Time</label>
                  <input
                    type="text"
                    required
                    maxLength={128}
                    value={marketReqPreferredTime}
                    onChange={(e) => setMarketReqPreferredTime(e.target.value)}
                    placeholder="e.g. Today at 4:00 PM or Saturday morning"
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  Message to {marketRequestModal.item.providerName || 'Item Owner'} {marketRequestModal.mode === 'buy' ? '(Pickup / Offer Details)' : '(Optional)'}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={marketReqMessage}
                  onChange={(e) => setMarketReqMessage(e.target.value)}
                  placeholder={marketRequestModal.mode === 'viewing'
                    ? 'Ask about condition, exact meetup spot, or viewing availability...'
                    : 'Confirm purchase, pickup/delivery arrangement, or payment readiness...'}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '10px 12px', border: '1px solid #e2e8f0', fontSize: '11px', color: '#475569', lineHeight: 1.45 }}>
                Your verified profile ({userProfile.name} {userProfile.surname}) will be shared with the item owner so they can review your profile and accept or reject your request.
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  disabled={isSendingMarketRequest}
                  onClick={() => {
                    playClickSound();
                    setMarketRequestModal(null);
                  }}
                  style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingMarketRequest}
                  style={{
                    flex: 1.5,
                    padding: '11px',
                    backgroundColor: marketRequestModal.mode === 'viewing' ? '#2563eb' : '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '12px',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  {isSendingMarketRequest
                    ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} />
                    : (marketRequestModal.mode === 'viewing' ? 'Send Viewing Request' : 'Send Buy Request')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ITEM OWNER POP-UP ANIMATION MESSAGE REQUEST (ACCEPT / REJECT + VIEW USER PROFILE) */}
      {activeOwnerMarketPopup && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(8px)', zIndex: 3170, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '26px', width: '100%', maxWidth: '420px', padding: '26px 22px', textAlign: 'center', boxShadow: '0 25px 55px -12px rgba(0, 0, 0, 0.38)', border: activeOwnerMarketPopup.requestType === 'buy' ? '2px solid #a7f3d0' : '2px solid #bfdbfe', animation: 'bounceIn 0.52s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                dismissedOwnerMarketPopupIdsRef.current.add(activeOwnerMarketPopup.id);
                setActiveOwnerMarketPopup(null);
              }}
              style={{ position: 'absolute', top: '14px', right: '14px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              title="Minimize for later"
            >
              <X style={{ width: '20px', height: '20px' }} />
            </button>

            <div style={{ position: 'relative', width: '76px', height: '76px', margin: '0 auto 12px auto', animation: 'starPop 0.5s ease-out both' }}>
              {activeOwnerMarketPopup.buyerSelfieUrl ? (
                <img
                  src={activeOwnerMarketPopup.buyerSelfieUrl}
                  alt={activeOwnerMarketPopup.buyerName}
                  style={{ width: '76px', height: '76px', borderRadius: '50%', objectFit: 'cover', border: `3px solid ${activeOwnerMarketPopup.requestType === 'buy' ? '#059669' : '#2563eb'}`, boxShadow: '0 8px 20px rgba(15,23,42,0.18)' }}
                />
              ) : (
                <div style={{ width: '76px', height: '76px', borderRadius: '50%', backgroundColor: activeOwnerMarketPopup.requestType === 'buy' ? '#d1fae5' : '#dbeafe', color: activeOwnerMarketPopup.requestType === 'buy' ? '#059669' : '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', fontWeight: 800 }}>
                  {(activeOwnerMarketPopup.buyerName || 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div style={{ position: 'absolute', bottom: '-2px', right: '-2px', width: '28px', height: '28px', borderRadius: '50%', backgroundColor: activeOwnerMarketPopup.requestType === 'buy' ? '#059669' : '#2563eb', color: '#ffffff', border: '2px solid #ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {activeOwnerMarketPopup.requestType === 'buy' ? <ShoppingBag style={{ width: '14px', height: '14px' }} /> : <Calendar style={{ width: '14px', height: '14px' }} />}
              </div>
              {isOwnerVerifiedBadge(activeOwnerMarketPopup.buyerId, activeOwnerMarketPopup.buyerIsVerified) && (
                <span
                  title="Verified"
                  aria-label="Verified"
                  style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-2px',
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    backgroundColor: '#16a34a',
                    border: '2px solid #ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 6px rgba(22, 163, 74, 0.45)',
                    zIndex: 5,
                    boxSizing: 'border-box',
                    pointerEvents: 'none',
                  }}
                >
                  <Check style={{ width: '13px', height: '13px', color: '#ffffff', strokeWidth: 3.5 }} />
                </span>
              )}
            </div>

            <span style={{
              display: 'inline-block',
              backgroundColor: activeOwnerMarketPopup.requestType === 'buy' ? '#d1fae5' : '#dbeafe',
              color: activeOwnerMarketPopup.requestType === 'buy' ? '#047857' : '#1d4ed8',
              fontSize: '11px',
              fontWeight: 800,
              padding: '4px 12px',
              borderRadius: '9999px',
              letterSpacing: '0.04em',
              marginBottom: '8px'
            }}>
              {activeOwnerMarketPopup.requestType === 'buy' ? 'NEW BUY REQUEST' : 'VIEWING ARRANGEMENT REQUEST'}
            </span>

            <h3 style={{ fontSize: '19px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px 0' }}>
              {activeOwnerMarketPopup.buyerName}
            </h3>
            <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 12px 0' }}>
              wants to {activeOwnerMarketPopup.requestType === 'buy' ? 'buy' : 'arrange a viewing for'}{' '}
              <strong style={{ color: '#0f172a' }}>{activeOwnerMarketPopup.listingTitle}</strong>
              {activeOwnerMarketPopup.listingPrice ? ` (${activeOwnerMarketPopup.listingPrice})` : ''}
            </p>

            {/* View User Profile Button */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleOpenBuyerProfile(activeOwnerMarketPopup);
              }}
              style={{
                width: '100%',
                padding: '9px 12px',
                backgroundColor: '#f8fafc',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                marginBottom: '12px'
              }}
            >
              <UserIcon style={{ width: '14px', height: '14px', color: '#2563eb' }} /> View Buyer&apos;s Profile
            </button>

            <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px', border: '1px solid #e2e8f0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px', fontSize: '12px' }}>
              {activeOwnerMarketPopup.preferredTime && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: '#64748b' }}>Preferred Time:</span>
                  <span style={{ fontWeight: 700, color: '#2563eb', textAlign: 'right' }}>{activeOwnerMarketPopup.preferredTime}</span>
                </div>
              )}
              {activeOwnerMarketPopup.buyerLocation && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: '#64748b' }}>Buyer Location:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{activeOwnerMarketPopup.buyerLocation}</span>
                </div>
              )}
              {activeOwnerMarketPopup.message && (
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', color: '#334155', fontStyle: 'italic', marginTop: '2px' }}>
                  "{activeOwnerMarketPopup.message}"
                </div>
              )}
            </div>

            <div style={{ textAlign: 'left', marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                Reply / Pickup Note or Rejection Reason (Optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={ownerPopupReplyInput}
                onChange={(e) => setOwnerPopupReplyInput(e.target.value)}
                placeholder="e.g. See you at 4 PM! or Item already sold..."
                style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '12px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                disabled={isRespondingMarketRequest}
                onClick={() => {
                  playClickSound();
                  handleOwnerRespondMarketRequest(activeOwnerMarketPopup, 'rejected');
                }}
                style={{ flex: 1, padding: '12px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                <XCircle style={{ width: '16px', height: '16px' }} /> Reject
              </button>
              <button
                type="button"
                disabled={isRespondingMarketRequest}
                onClick={() => {
                  playClickSound();
                  handleOwnerRespondMarketRequest(activeOwnerMarketPopup, 'accepted');
                }}
                style={{ flex: 1.4, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)' }}
              >
                {isRespondingMarketRequest
                  ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} />
                  : <><CheckCircle2 style={{ width: '16px', height: '16px' }} /> Accept</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BUYER NOTIFICATION POP-UP WHEN ITEM OWNER ACCEPTS OR REJECTS */}
      {activeBuyerMarketAlert && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(8px)', zIndex: 3185, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '390px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)', animation: 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{
              width: '68px',
              height: '68px',
              borderRadius: '50%',
              backgroundColor: activeBuyerMarketAlert.status === 'accepted' ? '#d1fae5' : '#fee2e2',
              color: activeBuyerMarketAlert.status === 'accepted' ? '#059669' : '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px auto',
              animation: 'starPop 0.45s ease-out both'
            }}>
              {activeBuyerMarketAlert.status === 'accepted' ? <CheckCircle2 style={{ width: '34px', height: '34px' }} /> : <XCircle style={{ width: '34px', height: '34px' }} />}
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px 0' }}>
              {activeBuyerMarketAlert.status === 'accepted'
                ? (activeBuyerMarketAlert.requestType === 'viewing' ? 'Viewing Accepted!' : 'Purchase Request Accepted!')
                : (activeBuyerMarketAlert.requestType === 'viewing' ? 'Viewing Request Declined' : 'Purchase Request Declined')}
            </h3>
            <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 14px 0', lineHeight: 1.5 }}>
              {activeBuyerMarketAlert.ownerName || 'The item owner'} has{' '}
              <strong>{activeBuyerMarketAlert.status}</strong> your {activeBuyerMarketAlert.requestType === 'viewing' ? 'viewing arrangement' : 'buy'} request for{' '}
              <strong>{activeBuyerMarketAlert.listingTitle}</strong>.
            </p>
            {activeBuyerMarketAlert.ownerReply && (
              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 12px', fontSize: '12px', color: '#0f172a', marginBottom: '16px', fontStyle: 'italic' }}>
                "{activeBuyerMarketAlert.ownerReply}"
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleDismissBuyerMarketAlert(activeBuyerMarketAlert);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: activeBuyerMarketAlert.status === 'accepted' ? '#059669' : '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* MARKET REQUESTS INBOX MODAL (FOR OWNERS & BUYERS) */}
      {marketRequestsDrawerOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(6px)', zIndex: 2850, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '480px', padding: '22px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', maxHeight: '88vh', overflowY: 'auto', boxSizing: 'border-box', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bell style={{ width: '18px', height: '18px', color: '#059669' }} /> Market Requests
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setMarketRequestsDrawerOpen(false);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            {/* Incoming Requests for Items You Own */}
            <div style={{ marginBottom: '18px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '8px', textTransform: 'uppercase' }}>
                Received Requests ({incomingMarketRequests.length})
              </div>
              {incomingMarketRequests.length === 0 ? (
                <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#f8fafc', fontSize: '12px', color: '#64748b', textAlign: 'center' }}>
                  No viewing or buy requests received yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {incomingMarketRequests.map((req) => (
                    <div key={req.id} style={{ padding: '12px', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                          <div style={{ position: 'relative', width: '36px', height: '36px', flexShrink: 0 }}>
                            {req.buyerSelfieUrl ? (
                              <img src={req.buyerSelfieUrl} alt={req.buyerName} style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                            ) : (
                              <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#dbeafe', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '12px' }}>
                                {(req.buyerName || 'U').slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            {isOwnerVerifiedBadge(req.buyerId, req.buyerIsVerified) && renderGreenVerifiedBadge(14, -2)}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{req.buyerName}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>{req.requestType === 'buy' ? 'Buy Request' : 'Viewing'} • {req.listingTitle}</div>
                          </div>
                        </div>
                        <span style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: '9999px',
                          textTransform: 'uppercase',
                          backgroundColor: req.status === 'accepted' ? '#d1fae5' : req.status === 'rejected' ? '#fee2e2' : '#fef3c7',
                          color: req.status === 'accepted' ? '#047857' : req.status === 'rejected' ? '#dc2626' : '#b45309',
                          flexShrink: 0
                        }}>
                          {req.status}
                        </span>
                      </div>

                      {req.preferredTime && (
                        <div style={{ fontSize: '11px', color: '#2563eb', fontWeight: 600 }}>Preferred time: {req.preferredTime}</div>
                      )}
                      {req.message && (
                        <div style={{ fontSize: '12px', color: '#334155', fontStyle: 'italic' }}>"{req.message}"</div>
                      )}

                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleOpenBuyerProfile(req);
                          }}
                          style={{ flex: 1, padding: '7px 8px', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                        >
                          <UserIcon style={{ width: '12px', height: '12px', color: '#2563eb' }} /> View Profile
                        </button>
                        {req.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setMarketRequestsDrawerOpen(false);
                                setOwnerPopupReplyInput('');
                                setActiveOwnerMarketPopup(req);
                              }}
                              style={{ flex: 1, padding: '7px 8px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Respond
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sent Requests by Current User */}
            {sentMarketRequests.length > 0 && (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '8px', textTransform: 'uppercase' }}>
                  My Sent Requests ({sentMarketRequests.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {sentMarketRequests.map((req) => (
                    <div key={req.id} style={{ padding: '10px 12px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{req.listingTitle}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{req.requestType === 'buy' ? 'Buy Request' : 'Viewing'} {req.preferredTime ? `• ${req.preferredTime}` : ''}</div>
                      </div>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: '9999px',
                        textTransform: 'uppercase',
                        backgroundColor: req.status === 'accepted' ? '#d1fae5' : req.status === 'rejected' ? '#fee2e2' : '#fef3c7',
                        color: req.status === 'accepted' ? '#047857' : req.status === 'rejected' ? '#dc2626' : '#b45309',
                        flexShrink: 0
                      }}>
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ITEM OWNER VIEW BUYER'S PROFILE MODAL */}
      {viewingBuyerProfile && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(8px)', zIndex: 3250, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '400px', padding: '26px 22px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)', position: 'relative', animation: 'bounceIn 0.38s ease-out', boxSizing: 'border-box' }}>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setViewingBuyerProfile(null);
              }}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
            >
              <X style={{ width: '20px', height: '20px' }} />
            </button>

            {viewingBuyerProfile.selfieUrl ? (
              <img
                src={viewingBuyerProfile.selfieUrl}
                alt={viewingBuyerProfile.name}
                style={{ width: '84px', height: '84px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', margin: '0 auto 12px auto', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.25)' }}
              />
            ) : (
              <div style={{ width: '84px', height: '84px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '26px', fontWeight: 800, margin: '0 auto 12px auto' }}>
                {(viewingBuyerProfile.name || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}

            <h3 style={{ fontSize: '19px', fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0' }}>
              {viewingBuyerProfile.name}{viewingBuyerProfile.surname ? ` ${viewingBuyerProfile.surname}` : ''}
            </h3>

            {viewingBuyerProfile.isVerified && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#d1fae5', color: '#047857', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px', marginBottom: '14px' }}>
                <ShieldCheck style={{ width: '13px', height: '13px' }} /> Verified Member
              </div>
            )}

            {isLoadingBuyerProfile && (
              <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                <Loader2 style={{ width: '13px', height: '13px', animation: 'spin 1s linear infinite' }} /> Loading latest profile...
              </div>
            )}

            <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '14px', border: '1px solid #e2e8f0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '13px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                <span style={{ color: '#64748b' }}>Email:</span>
                <span style={{ fontWeight: 600, color: '#0f172a', wordBreak: 'break-all', textAlign: 'right' }}>{viewingBuyerProfile.email}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                <span style={{ color: '#64748b' }}>Contact:</span>
                <span style={{ fontWeight: 700, color: '#059669', textAlign: 'right' }}>{viewingBuyerProfile.contact || 'Not provided'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                <span style={{ color: '#64748b' }}>Location:</span>
                <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{viewingBuyerProfile.location || 'Not provided'}</span>
              </div>
              {viewingBuyerProfile.countryName && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                  <span style={{ color: '#64748b' }}>Country:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{viewingBuyerProfile.countryName}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setViewingBuyerProfile(null);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              Close Profile
            </button>
          </div>
        </div>
      )}

      {/* MARKET ITEM LISTING CONGRATULATIONS POP-UP ANIMATION MODAL */}
      {marketCongratModalOpen && marketCongratData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', zIndex: 3180, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '400px', padding: '30px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ width: '74px', height: '74px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto', boxShadow: '0 8px 24px rgba(5, 150, 105, 0.3)', animation: 'starPop 0.55s ease-out both' }}>
              <ShoppingBag style={{ width: '36px', height: '36px' }} />
            </div>

            {marketCongratData.images && marketCongratData.images.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginBottom: '14px' }}>
                {marketCongratData.images.slice(0, 4).map((imgSrc, idx) => (
                  <img
                    key={idx}
                    src={imgSrc}
                    alt={`Uploaded item ${idx + 1}`}
                    style={{ width: '54px', height: '54px', borderRadius: '10px', objectFit: 'cover', border: '2px solid #10b981', animation: `starPop 0.4s ease-out ${idx * 0.08}s both` }}
                  />
                ))}
              </div>
            )}

            <h3 style={{ fontSize: '21px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Congratulations! <Sparkles style={{ width: '22px', height: '22px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 18px 0', lineHeight: 1.5 }}>
              Your item <strong>{marketCongratData.title}</strong> is now live for sale in Market and pinned on the map at <strong>{marketCongratData.location}</strong>!
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleViewListingOnMap(marketCongratData);
                }}
                style={{ width: '100%', padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)' }}
              >
                <MapPin style={{ width: '17px', height: '17px' }} /> View Listing on Map
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setMarketCongratModalOpen(false);
                  setMarketCongratData(null);
                }}
                style={{ width: '100%', padding: '11px', backgroundColor: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Stay in Market
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REFERRAL APPROVED CONGRATULATIONS POP-UP ANIMATION MODAL */}
      {referralApprovedCongratModalOpen && referralApprovedCongratData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.68)', backdropFilter: 'blur(8px)', zIndex: 3190, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '26px', width: '100%', maxWidth: '400px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 55px -12px rgba(5, 150, 105, 0.38)', border: '2px solid #a7f3d0', animation: 'bounceIn 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box', position: 'relative' }}>
            <div style={{ position: 'relative', width: '84px', height: '84px', margin: '0 auto 14px auto', animation: 'starPop 0.55s ease-out both' }}>
              {referralApprovedCongratData.selfieUrl ? (
                <img
                  src={referralApprovedCongratData.selfieUrl}
                  alt="Approved Profile"
                  style={{ width: '84px', height: '84px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #059669', boxShadow: '0 10px 24px rgba(5, 150, 105, 0.3)' }}
                />
              ) : (
                <div style={{ width: '84px', height: '84px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '3px solid #059669' }}>
                  <ShieldCheck style={{ width: '40px', height: '40px' }} />
                </div>
              )}
              <div style={{ position: 'absolute', bottom: '-2px', right: '-2px', width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#059669', color: '#ffffff', border: '2.5px solid #ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 8px rgba(0,0,0,0.2)', animation: 'starPop 0.5s ease-out 0.18s both' }}>
                <CheckCircle2 style={{ width: '17px', height: '17px' }} />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginBottom: '10px' }}>
              {[0, 1, 2, 3, 4].map((idx) => (
                <Sparkles
                  key={idx}
                  style={{
                    width: idx === 2 ? '24px' : '18px',
                    height: idx === 2 ? '24px' : '18px',
                    color: idx % 2 === 0 ? '#f59e0b' : '#10b981',
                    animation: `starPop 0.45s ease-out ${idx * 0.08}s both`
                  }}
                />
              ))}
            </div>

            <span style={{ display: 'inline-block', backgroundColor: '#d1fae5', color: '#047857', fontSize: '11px', fontWeight: 800, padding: '4px 12px', borderRadius: '9999px', letterSpacing: '0.05em', marginBottom: '10px' }}>
              REFERRAL APPROVED
            </span>

            <h3 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Congratulations! <Award style={{ width: '22px', height: '22px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 20px 0', lineHeight: 1.55 }}>
              Great news{referralApprovedCongratData.referredName ? `, ${referralApprovedCongratData.referredName}` : ''}! Your referral verification has been <strong>approved</strong> and your account is now active.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  dismissReferralApprovedCongrat(false);
                }}
                style={{ width: '100%', padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 6px 16px rgba(5, 150, 105, 0.35)' }}
              >
                <CheckCircle2 style={{ width: '17px', height: '17px' }} /> Awesome, Let&apos;s Go!
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  dismissReferralApprovedCongrat(true);
                }}
                style={{ width: '100%', padding: '11px', backgroundColor: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                View My Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT MARKET ITEM FOR SALE MODAL */}
      {marketModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: 2650, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '480px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', position: 'relative', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShoppingBag style={{ width: '20px', height: '20px', color: '#059669' }} /> {editingMarketListing ? 'Edit Item Listing' : 'Post Item for Sale'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setMarketModalOpen(false);
                  setEditingMarketListing(null);
                  setMarketLocationSuggestions([]);
                  setIsLoadingMarketLocationSuggestions(false);
                  setMarketLocationInputFocused(false);
                  setMarketLocationSearchPerformed(false);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            <form onSubmit={handleMarketListingSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Item Title</label>
                <input
                  type="text"
                  required
                  maxLength={128}
                  value={marketTitle}
                  onChange={(e) => setMarketTitle(e.target.value)}
                  placeholder="e.g. Heavy Duty Cordless Drill Set"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Category</label>
                <select
                  value={marketCategory}
                  onChange={(e) => setMarketCategory(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                >
                  {MARKET_ITEM_CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>
                    Selling Price ({activeCurrency.code} • {activeCurrency.symbol})
                  </label>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#059669' }}>
                    {activeCurrency.countryName}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', borderRadius: '12px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', overflow: 'hidden' }}>
                  <span style={{ padding: '10px 12px', backgroundColor: '#ecfdf5', color: '#047857', fontWeight: 800, fontSize: '14px', borderRight: '1px solid #cbd5e1', flexShrink: 0 }}>
                    {activeCurrency.symbol}
                  </span>
                  <input
                    type="text"
                    maxLength={64}
                    value={marketPriceOrReward}
                    onChange={(e) => setMarketPriceOrReward(e.target.value)}
                    placeholder={`e.g. ${activeCurrency.symbol}${activeCurrency.symbol.length > 1 && !activeCurrency.symbol.endsWith('$') ? ' ' : ''}${activeCurrency.exampleAmount} or Negotiable`}
                    style={{ width: '100%', padding: '10px 14px', border: 'none', fontSize: '14px', backgroundColor: 'transparent', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* Upload Up to 4 Images from Device */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Item Photos (Up to 4 images)</label>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: marketImages.length >= 4 ? '#059669' : '#64748b' }}>
                    {marketImages.length} / 4
                  </span>
                </div>
                <div style={{ border: '2px dashed #cbd5e1', borderRadius: '12px', padding: '12px', backgroundColor: '#f8fafc', textAlign: 'center' }}>
                  <input
                    type="file"
                    id="market-images-upload"
                    multiple
                    accept="image/*"
                    onChange={handleMarketImagesUpload}
                    disabled={marketImages.length >= 4}
                    style={{ display: 'none' }}
                  />
                  <label
                    htmlFor="market-images-upload"
                    style={{
                      cursor: marketImages.length >= 4 ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: marketImages.length >= 4 ? '#94a3b8' : '#059669'
                    }}
                  >
                    <ImageIcon style={{ width: '18px', height: '18px' }} />
                    {marketImages.length >= 4 ? 'Maximum 4 images uploaded' : 'Choose photos from device'}
                  </label>
                </div>

                {marketImages.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginTop: '10px' }}>
                    {marketImages.map((imgSrc, idx) => (
                      <div key={idx} style={{ position: 'relative', height: '72px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #cbd5e1' }}>
                        <img src={imgSrc} alt={`Preview ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleRemoveMarketImage(idx);
                          }}
                          style={{ position: 'absolute', top: '3px', right: '3px', width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.78)', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                          title="Remove photo"
                        >
                          <X style={{ width: '12px', height: '12px' }} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Description</label>
                <textarea
                  required
                  maxLength={500}
                  rows={3}
                  value={marketDescription}
                  onChange={(e) => setMarketDescription(e.target.value)}
                  placeholder="Describe item condition, specifications, and pickup details..."
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

              {/* Chosen Location with Search Suggestions + GPS Auto-Detect */}
              <div style={{ position: 'relative', zIndex: 50 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Chosen Map Location</label>
                    {marketLat !== null && marketLng !== null && (
                      <span style={{ fontSize: '11px', color: '#047857', fontWeight: 700, backgroundColor: '#d1fae5', border: '1px solid #a7f3d0', padding: '1px 8px', borderRadius: '9999px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Check style={{ width: '11px', height: '11px' }} /> 1 Location Chosen
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleAutoDetectMarketLocation();
                    }}
                    disabled={isAutoDetectingMarketLoc}
                    style={{ background: 'none', border: 'none', color: '#059669', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                  >
                    <Compass style={{ width: '13px', height: '13px' }} />
                    {isAutoDetectingMarketLoc ? 'Detecting...' : 'Use Current GPS'}
                  </button>
                </div>

                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    maxLength={256}
                    autoComplete="off"
                    value={marketLocation}
                    onFocus={() => {
                      setMarketLocationInputFocused(true);
                      if (marketLocation.trim().length >= 2 && marketLocationSuggestions.length === 0 && !isLoadingMarketLocationSuggestions) {
                        handleMarketLocationInputChange(marketLocation, true);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => setMarketLocationInputFocused(false), 200);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setMarketLocationInputFocused(false);
                      }
                    }}
                    onChange={(e) => handleMarketLocationInputChange(e.target.value)}
                    placeholder="Type city, street, or address to see suggestions..."
                    style={{ width: '100%', padding: '10px 36px 10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                  />
                  {isLoadingMarketLocationSuggestions ? (
                    <Loader2 style={{ position: 'absolute', right: '11px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: '#059669', animation: 'spin 1s linear infinite', pointerEvents: 'none' }} />
                  ) : marketLocation ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        playClickSound();
                        handleMarketLocationInputChange('');
                      }}
                      aria-label="Clear location"
                      style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <X style={{ width: '15px', height: '15px' }} />
                    </button>
                  ) : null}
                </div>

                {marketLocationInputFocused && marketLocation.trim().length >= 2 && (isLoadingMarketLocationSuggestions || marketLocationSuggestions.length > 0 || marketLocationSearchPerformed) && (
                  <div
                    role="listbox"
                    aria-label="Location suggestions"
                    style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', marginTop: '6px', zIndex: 60, boxShadow: '0 14px 32px rgba(15, 23, 42, 0.16)', maxHeight: '220px', overflowY: 'auto' }}
                  >
                    <div style={{ padding: '7px 12px', backgroundColor: '#f8fafc', borderBottom: '1px solid #f1f5f9', fontSize: '11px', fontWeight: 700, color: '#059669', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin style={{ width: '12px', height: '12px' }} /> Tap to choose 1 location for your map pin:
                    </div>

                    {isLoadingMarketLocationSuggestions && marketLocationSuggestions.length === 0 ? (
                      <div style={{ padding: '12px 14px', fontSize: '12.5px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Loader2 style={{ width: '14px', height: '14px', color: '#059669', animation: 'spin 1s linear infinite', flexShrink: 0 }} />
                        <span>Searching map locations...</span>
                      </div>
                    ) : marketLocationSuggestions.length > 0 ? (
                      marketLocationSuggestions.map((sugg: any, sIdx: number) => (
                        <button
                          key={`${sugg.lat ?? sIdx}-${sugg.lon ?? sIdx}-${sIdx}`}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleSelectMarketLocationSuggestion(sugg)}
                          style={{ width: '100%', textAlign: 'left', backgroundColor: '#ffffff', border: 'none', borderBottom: sIdx < marketLocationSuggestions.length - 1 ? '1px solid #f1f5f9' : 'none', padding: '10px 14px', cursor: 'pointer', display: 'flex', alignItems: 'flex-start', gap: '9px' }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f1f5f9')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                        >
                          <MapPin style={{ width: '15px', height: '15px', color: '#059669', flexShrink: 0, marginTop: '2px' }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {sugg.primary || sugg.display_name}
                            </div>
                            {sugg.secondary && (
                              <div style={{ fontSize: '11.5px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                                {sugg.secondary}
                              </div>
                            )}
                          </div>
                          <span style={{ fontSize: '10.5px', color: '#047857', fontWeight: 700, backgroundColor: '#d1fae5', padding: '2px 7px', borderRadius: '6px', flexShrink: 0, alignSelf: 'center' }}>
                            Choose
                          </span>
                        </button>
                      ))
                    ) : (
                      <div style={{ padding: '12px 14px', fontSize: '12px', color: '#64748b', textAlign: 'center' }}>
                        No locations found matching "{marketLocation}". Try another city or street.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Contact Information</label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={marketContact}
                  onChange={(e) => setMarketContact(e.target.value)}
                  placeholder="Phone, WhatsApp, or email"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              <button
                type="submit"
                disabled={isSavingMarket}
                style={{ width: '100%', padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', marginTop: '6px', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                {isSavingMarket ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : (editingMarketListing ? 'Save Changes' : 'Post Item for Sale')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* FULL-SCREEN REFERRAL SELFIE & ID DOCUMENTS REVIEW MODAL */}
      {selectedReferralReview && (() => {
        const liveReferral = joinedReferrals.find(r => r.id === selectedReferralReview.id) || selectedReferralReview;
        const statusLabel = liveReferral.status === 'approved'
          ? 'Approved'
          : liveReferral.status === 'rejected'
            ? 'Rejected'
            : liveReferral.status === 'frozen'
              ? 'Frozen'
              : 'Pending Review';
        const statusColor = liveReferral.status === 'approved'
          ? '#10b981'
          : liveReferral.status === 'rejected'
            ? '#ef4444'
            : liveReferral.status === 'frozen'
              ? '#0284c7'
              : '#f59e0b';
        return (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: '#020617', zIndex: 3000, display: 'flex', flexDirection: 'column', color: '#ffffff' }}>
            {/* Top Full-Screen Inspection Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '14px 18px', backgroundColor: '#0f172a', borderBottom: '1px solid #1e293b', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                <img src={liveReferral.selfieUrl} alt="Selfie" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: `2px solid ${statusColor}`, flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {liveReferral.referredName || liveReferral.referredEmail}
                    </h3>
                    <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', backgroundColor: statusColor, color: '#ffffff', textTransform: 'uppercase' }}>
                      {statusLabel}
                    </span>
                    {liveReferral.status === 'pending' && liveReferral.resubmittedAt && (
                      <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', backgroundColor: '#2563eb', color: '#ffffff', textTransform: 'uppercase' }}>
                        Resubmitted{liveReferral.resubmittedItem === 'selfie' ? ' · Selfie' : liveReferral.resubmittedItem === 'id_documents' ? ' · ID' : liveReferral.resubmittedItem === 'both' ? ' · Both' : ''}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {liveReferral.referredEmail} {liveReferral.referredContact ? `• ${liveReferral.referredContact}` : ''} {liveReferral.referredLocation ? `• ${liveReferral.referredLocation}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  if (focusedAttachment) {
                    setFocusedAttachment(null);
                    setAttachmentZoom(1);
                  } else {
                    setSelectedReferralReview(null);
                    setRejectReasonMode(false);
                    setFreezeReasonMode(false);
                  }
                }}
                style={{ backgroundColor: '#1e293b', color: '#ffffff', border: '1px solid #334155', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
              >
                <X style={{ width: '16px', height: '16px' }} /> {focusedAttachment ? 'Back to All' : 'Close'}
              </button>
            </div>

            {/* Main Full-Screen Gallery / Single Zoomed View */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {focusedAttachment ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', minHeight: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#0f172a', padding: '8px 14px', borderRadius: '9999px', border: '1px solid #334155' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#e2e8f0' }}>{focusedAttachment.label}</span>
                    {focusedAttachment.fileType.startsWith('image/') && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setAttachmentZoom(z => Math.max(1, +(z - 0.5).toFixed(1)));
                          }}
                          style={{ background: '#1e293b', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                        >
                          <ZoomOut style={{ width: '14px', height: '14px' }} />
                        </button>
                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>{Math.round(attachmentZoom * 100)}%</span>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setAttachmentZoom(z => Math.min(3, +(z + 0.5).toFixed(1)));
                          }}
                          style={{ background: '#1e293b', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                        >
                          <ZoomIn style={{ width: '14px', height: '14px' }} />
                        </button>
                      </>
                    )}
                  </div>
                  <div style={{ width: '100%', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', backgroundColor: '#0f172a', borderRadius: '16px', padding: '12px', boxSizing: 'border-box' }}>
                    {focusedAttachment.fileType.startsWith('image/') ? (
                      <img
                        src={focusedAttachment.dataUrl}
                        alt={focusedAttachment.label}
                        style={{ maxWidth: '100%', maxHeight: '68vh', objectFit: 'contain', transform: `scale(${attachmentZoom})`, transition: 'transform 0.2s', borderRadius: '12px' }}
                      />
                    ) : (
                      <iframe
                        src={focusedAttachment.dataUrl}
                        title={focusedAttachment.label}
                        style={{ width: '100%', height: '68vh', border: 'none', borderRadius: '12px', backgroundColor: '#ffffff' }}
                      />
                    )}
                  </div>
                  {/* Full-Screen Decision Controls */}
                  <div style={{ display: 'flex', gap: '10px', width: '100%', maxWidth: '420px', justifyContent: 'center' }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        const reason = prompt('Enter reason for rejecting payment proof / referral:');
                        if (reason) {
                          handleRejectPaymentProof(liveReferral, reason);
                          setFocusedAttachment(null);
                        }
                      }}
                      style={{ flex: 1, padding: '10px 14px', backgroundColor: '#7f1d1d', color: '#fca5a5', border: '1px solid #ef4444', borderRadius: '10px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Reject Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleApprovePaymentProof(liveReferral);
                        setFocusedAttachment(null);
                      }}
                      style={{ flex: 1, padding: '10px 14px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)' }}
                    >
                      Approve Payment &amp; Referral
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ maxWidth: '960px', width: '100%', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '16px' }}>
                  {/* Attached Face Selfie Card */}
                  <div style={{ backgroundColor: '#0f172a', borderRadius: '18px', border: '1px solid #334155', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Camera style={{ width: '16px', height: '16px', color: '#a78bfa' }} /> Attached Face Selfie
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleDownloadFile(liveReferral.selfieUrl, `referral_selfie_${liveReferral.referredName || 'user'}.jpg`);
                          }}
                          style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          title="Download Selfie"
                        >
                          <Download style={{ width: '12px', height: '12px' }} /> Download
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setAttachmentZoom(1);
                            setFocusedAttachment({
                              label: 'Face Selfie',
                              fileType: 'image/jpeg',
                              dataUrl: liveReferral.selfieUrl
                            });
                          }}
                          style={{ backgroundColor: '#1e293b', color: '#e2e8f0', border: '1px solid #475569', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Maximize2 style={{ width: '12px', height: '12px' }} /> Zoom
                        </button>
                      </div>
                    </div>
                    <img
                      src={liveReferral.selfieUrl}
                      alt="Referral Face Selfie"
                      onClick={() => {
                        playClickSound();
                        setAttachmentZoom(1);
                        setFocusedAttachment({
                          label: 'Face Selfie',
                          fileType: 'image/jpeg',
                          dataUrl: liveReferral.selfieUrl
                        });
                      }}
                      style={{ width: '100%', height: '320px', objectFit: 'contain', backgroundColor: '#020617', borderRadius: '12px', cursor: 'pointer' }}
                    />
                    {(() => {
                      const partStatuses = resolveReferralItemStatuses(liveReferral);
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: partStatuses.selfieStatus === 'approved' ? '#34d399' : partStatuses.selfieStatus === 'rejected' ? '#f87171' : '#fbbf24' }}>
                            Selfie Status: {partStatuses.selfieStatus === 'approved' ? 'Approved' : partStatuses.selfieStatus === 'rejected' ? 'Rejected' : 'Pending'}
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              disabled={isSubmittingReferralDecision}
                              onClick={() => {
                                playClickSound();
                                handleSetReferralPartStatus(liveReferral, 'selfie', 'approved');
                              }}
                              style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #059669', backgroundColor: partStatuses.selfieStatus === 'approved' ? '#059669' : 'rgba(5,150,105,0.18)', color: '#ffffff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Approve Selfie
                            </button>
                            <button
                              type="button"
                              disabled={isSubmittingReferralDecision}
                              onClick={() => {
                                playClickSound();
                                handleSetReferralPartStatus(liveReferral, 'selfie', 'rejected');
                              }}
                              style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #dc2626', backgroundColor: partStatuses.selfieStatus === 'rejected' ? '#dc2626' : 'rgba(220,38,38,0.18)', color: '#ffffff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Reject Selfie
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Attached ID Document Cards */}
                  {liveReferral.idDocuments.map((docItem, idx) => (
                    <div key={idx} style={{ backgroundColor: '#0f172a', borderRadius: '18px', border: '1px solid #334155', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <FileText style={{ width: '16px', height: '16px', color: '#60a5fa', flexShrink: 0 }} /> ID Document {idx + 1}: {docItem.name}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleDownloadFile(docItem.dataUrl, docItem.name || `id_document_${idx + 1}.jpg`);
                            }}
                            style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                            title={`Download ${docItem.name}`}
                          >
                            <Download style={{ width: '12px', height: '12px' }} /> Download
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setAttachmentZoom(1);
                              setFocusedAttachment({
                                label: `ID Document ${idx + 1}: ${docItem.name}`,
                                fileType: docItem.fileType || 'image/jpeg',
                                dataUrl: docItem.dataUrl
                              });
                            }}
                            style={{ backgroundColor: '#1e293b', color: '#e2e8f0', border: '1px solid #475569', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}
                          >
                            <Maximize2 style={{ width: '12px', height: '12px' }} /> Expand
                          </button>
                        </div>
                      </div>
                      {docItem.fileType.startsWith('image/') ? (
                        <img
                          src={docItem.dataUrl}
                          alt={docItem.name}
                          onClick={() => {
                            playClickSound();
                            setAttachmentZoom(1);
                            setFocusedAttachment({
                              label: `ID Document ${idx + 1}: ${docItem.name}`,
                              fileType: docItem.fileType,
                              dataUrl: docItem.dataUrl
                            });
                          }}
                          style={{ width: '100%', height: '320px', objectFit: 'contain', backgroundColor: '#020617', borderRadius: '12px', cursor: 'pointer' }}
                        />
                      ) : (
                        <iframe
                          src={docItem.dataUrl}
                          title={docItem.name}
                          style={{ width: '100%', height: '320px', border: 'none', borderRadius: '12px', backgroundColor: '#ffffff' }}
                        />
                      )}
                      {idx === liveReferral.idDocuments.length - 1 && (() => {
                        const partStatuses = resolveReferralItemStatuses(liveReferral);
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: partStatuses.idStatus === 'approved' ? '#34d399' : partStatuses.idStatus === 'rejected' ? '#f87171' : '#fbbf24' }}>
                              ID Documents Status: {partStatuses.idStatus === 'approved' ? 'Approved' : partStatuses.idStatus === 'rejected' ? 'Rejected' : 'Pending'}
                            </span>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                disabled={isSubmittingReferralDecision}
                                onClick={() => {
                                  playClickSound();
                                  handleSetReferralPartStatus(liveReferral, 'id', 'approved');
                                }}
                                style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #059669', backgroundColor: partStatuses.idStatus === 'approved' ? '#059669' : 'rgba(5,150,105,0.18)', color: '#ffffff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Approve ID
                              </button>
                              <button
                                type="button"
                                disabled={isSubmittingReferralDecision}
                                onClick={() => {
                                  playClickSound();
                                  handleSetReferralPartStatus(liveReferral, 'id', 'rejected');
                                }}
                                style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #dc2626', backgroundColor: partStatuses.idStatus === 'rejected' ? '#dc2626' : 'rgba(220,38,38,0.18)', color: '#ffffff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Reject ID
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ))}

                  {/* Payment Proof Documents Card */}
                  {liveReferral.paymentProofDocuments && liveReferral.paymentProofDocuments.map((docItem, idx) => (
                    <div key={`pp-${idx}`} style={{ backgroundColor: '#0f172a', borderRadius: '18px', border: liveReferral.paymentProofStatus === 'approved' ? '1px solid #10b981' : '1px solid #f59e0b', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <CreditCard style={{ width: '16px', height: '16px', color: '#38bdf8' }} /> Subscription Payment Proof {idx + 1}: {docItem.name}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleDownloadFile(docItem.dataUrl, `payment_proof_${liveReferral.referredName || 'user'}_${idx + 1}`);
                            }}
                            style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                            title="Download Proof"
                          >
                            <Download style={{ width: '12px', height: '12px' }} /> Download
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setAttachmentZoom(1);
                              setFocusedAttachment({
                                label: `Payment Proof ${idx + 1}`,
                                fileType: docItem.fileType,
                                dataUrl: docItem.dataUrl
                              });
                            }}
                            style={{ backgroundColor: '#1e293b', color: '#e2e8f0', border: '1px solid #475569', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Maximize2 style={{ width: '12px', height: '12px' }} /> Zoom
                          </button>
                        </div>
                      </div>
                      {docItem.fileType.startsWith('image/') ? (
                        <img
                          src={docItem.dataUrl}
                          alt={docItem.name}
                          onClick={() => {
                            playClickSound();
                            setAttachmentZoom(1);
                            setFocusedAttachment({
                              label: `Payment Proof ${idx + 1}`,
                              fileType: docItem.fileType,
                              dataUrl: docItem.dataUrl
                            });
                          }}
                          style={{ width: '100%', height: '320px', objectFit: 'contain', backgroundColor: '#020617', borderRadius: '12px', cursor: 'pointer' }}
                        />
                      ) : (
                        <iframe
                          src={docItem.dataUrl}
                          title={docItem.name}
                          style={{ width: '100%', height: '320px', border: 'none', borderRadius: '12px', backgroundColor: '#ffffff' }}
                        />
                      )}
                      {liveReferral.paymentProofStatus === 'pending' && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              const reason = prompt('Enter reason for rejecting subscription payment proof:');
                              if (reason) {
                                handleRejectPaymentProof(liveReferral, reason);
                              }
                            }}
                            style={{ flex: 1, padding: '10px', backgroundColor: '#7f1d1d', color: '#fca5a5', border: '1px solid #ef4444', borderRadius: '10px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Reject Payment
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleApprovePaymentProof(liveReferral);
                            }}
                            style={{ flex: 1, padding: '10px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Approve Payment
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {liveReferral.status === 'rejected' && liveReferral.rejectionReason && !rejectReasonMode && !freezeReasonMode && (
                <div style={{ maxWidth: '960px', width: '100%', margin: '0 auto', backgroundColor: 'rgba(127, 29, 29, 0.5)', border: '1px solid #ef4444', borderRadius: '14px', padding: '12px 16px', fontSize: '13px', color: '#fecaca' }}>
                  <strong>Previous Rejection Reason:</strong> {liveReferral.rejectionReason}
                </div>
              )}
              {liveReferral.status === 'frozen' && !rejectReasonMode && !freezeReasonMode && (
                <div style={{ maxWidth: '960px', width: '100%', margin: '0 auto', backgroundColor: 'rgba(12, 74, 110, 0.55)', border: '1px solid #38bdf8', borderRadius: '14px', padding: '12px 16px', fontSize: '13px', color: '#bae6fd' }}>
                  <strong>Account Frozen:</strong> {liveReferral.frozenReason || 'Account frozen by referrer.'}
                </div>
              )}
            </div>

            {/* Bottom Sticky Decision Bar */}
            <div style={{ backgroundColor: '#0f172a', borderTop: '1px solid #1e293b', padding: '14px 18px', flexShrink: 0 }}>
              <div style={{ maxWidth: '760px', margin: '0 auto' }}>
                {rejectReasonMode ? (
                  <form onSubmit={handleRejectReferralSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#fca5a5' }}>
                      Give a reason for rejecting {liveReferral.referredName || liveReferral.referredEmail}:
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#cbd5e1' }}>
                        What must the user resubmit?
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {([
                          { id: 'selfie', label: 'Face Selfie Only (ID Approved)' },
                          { id: 'id', label: 'ID Documents Only (Selfie Approved)' },
                          { id: 'both', label: 'Both Selfie & ID' },
                        ] as const).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setReferralRejectTarget(opt.id);
                            }}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              border: referralRejectTarget === opt.id ? '1.5px solid #f87171' : '1px solid #334155',
                              backgroundColor: referralRejectTarget === opt.id ? '#991b1b' : '#1e293b',
                              color: '#ffffff',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {REFERRAL_REJECT_SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setReferralRejectReason(s);
                            setReferralRejectTarget(inferReferralRejectTarget(s));
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: referralRejectReason === s ? '1px solid #ef4444' : '1px solid #334155',
                            backgroundColor: referralRejectReason === s ? '#7f1d1d' : '#1e293b',
                            color: '#f1f5f9',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <textarea
                      required
                      maxLength={500}
                      rows={2}
                      value={referralRejectReason}
                      onChange={(e) => setReferralRejectReason(e.target.value)}
                      placeholder="Explain why this referral is being rejected..."
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #475569', backgroundColor: '#020617', color: '#ffffff', fontSize: '13px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }}
                    />
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        disabled={isSubmittingReferralDecision}
                        onClick={() => {
                          playClickSound();
                          setRejectReasonMode(false);
                        }}
                        style={{ flex: 1, padding: '11px', backgroundColor: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingReferralDecision || !referralRejectReason.trim()}
                        style={{ flex: 2, padding: '11px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: isSubmittingReferralDecision ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        {isSubmittingReferralDecision ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} /> : <><XCircle style={{ width: '16px', height: '16px' }} /> Confirm Rejection</>}
                      </button>
                    </div>
                  </form>
                ) : freezeReasonMode ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleToggleFreezeReferral(liveReferral, referralFreezeReason);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#7dd3fc' }}>
                      Freeze referral account for {liveReferral.referredName || liveReferral.referredEmail}:
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {REFERRAL_FREEZE_SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setReferralFreezeReason(s);
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: referralFreezeReason === s ? '1px solid #38bdf8' : '1px solid #334155',
                            backgroundColor: referralFreezeReason === s ? '#0c4a6e' : '#1e293b',
                            color: '#f1f5f9',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <textarea
                      maxLength={500}
                      rows={2}
                      value={referralFreezeReason}
                      onChange={(e) => setReferralFreezeReason(e.target.value)}
                      placeholder="Optional note explaining why this account is frozen..."
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #475569', backgroundColor: '#020617', color: '#ffffff', fontSize: '13px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }}
                    />
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        disabled={isSubmittingReferralDecision}
                        onClick={() => {
                          playClickSound();
                          setFreezeReasonMode(false);
                        }}
                        style={{ flex: 1, padding: '11px', backgroundColor: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingReferralDecision}
                        style={{ flex: 2, padding: '11px', backgroundColor: '#0284c7', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: isSubmittingReferralDecision ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        {isSubmittingReferralDecision ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} /> : <><Snowflake style={{ width: '16px', height: '16px' }} /> Confirm Freeze Account</>}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={isSubmittingReferralDecision}
                      onClick={() => {
                        playClickSound();
                        const currentStatuses = resolveReferralItemStatuses(liveReferral);
                        if (currentStatuses.selfieStatus === 'rejected' && currentStatuses.idStatus !== 'rejected') {
                          setReferralRejectTarget('selfie');
                        } else if (currentStatuses.idStatus === 'rejected' && currentStatuses.selfieStatus !== 'rejected') {
                          setReferralRejectTarget('id');
                        } else {
                          setReferralRejectTarget('both');
                        }
                        setRejectReasonMode(true);
                        setFreezeReasonMode(false);
                      }}
                      style={{ flex: 1, padding: '12px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', minWidth: '110px' }}
                    >
                      <XCircle style={{ width: '16px', height: '16px' }} /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingReferralDecision}
                      onClick={() => {
                        playClickSound();
                        if (liveReferral.status === 'frozen') {
                          handleToggleFreezeReferral(liveReferral);
                        } else {
                          setFreezeReasonMode(true);
                          setRejectReasonMode(false);
                        }
                      }}
                      style={{ flex: 1, padding: '12px', backgroundColor: '#0284c7', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: isSubmittingReferralDecision ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', minWidth: '120px' }}
                    >
                      <Snowflake style={{ width: '16px', height: '16px' }} /> {liveReferral.status === 'frozen' ? 'Unfreeze' : 'Freeze Account'}
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingReferralDecision}
                      onClick={() => {
                        playClickSound();
                        handleApproveReferral(liveReferral);
                      }}
                      style={{ flex: 1.2, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: isSubmittingReferralDecision ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', minWidth: '140px' }}
                    >
                      {isSubmittingReferralDecision ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} /> : <><CheckCircle2 style={{ width: '16px', height: '16px' }} /> Approve Referral</>}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* NOTIFICATIONS MODAL (Latest Services & Market Item Posts) */}
      {notificationsModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.58)', backdropFilter: 'blur(6px)', zIndex: 2900, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '460px', maxHeight: '84vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)', animation: 'bounceIn 0.3s ease-out', boxSizing: 'border-box' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', backgroundColor: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '12px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Bell style={{ width: '19px', height: '19px' }} />
                </div>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    Notifications {unreadPostNotifCount > 0 ? `(${unreadPostNotifCount} new)` : ''}
                  </h3>
                  <p style={{ fontSize: '11px', color: '#64748b', margin: '1px 0 0 0' }}>
                    Latest service &amp; market item posts
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {unreadPostNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      markAllNotifsRead();
                    }}
                    style={{ backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '5px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Mark read
                  </button>
                )}
                {visiblePostNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      clearAllNotifications();
                    }}
                    style={{ backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '8px', padding: '5px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    title="Clear all notifications"
                  >
                    <Trash2 style={{ width: '12px', height: '12px' }} /> Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setActiveFeatureInfo('notifications');
                  }}
                  style={{ width: '30px', height: '30px', borderRadius: '8px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  title="About Notifications"
                  aria-label="About Notifications feature"
                >
                  <Info style={{ width: '15px', height: '15px' }} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setNotificationsModalOpen(false);
                    setSettingsModalOpen(true);
                  }}
                  style={{ width: '30px', height: '30px', borderRadius: '8px', backgroundColor: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  title="Notification Settings"
                >
                  <Settings style={{ width: '15px', height: '15px' }} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setNotificationsModalOpen(false);
                  }}
                  style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
                >
                  <X style={{ width: '20px', height: '20px' }} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {!notificationsEnabled ? (
                <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b' }}>
                  <Bell style={{ width: '36px', height: '36px', color: '#cbd5e1', margin: '0 auto 10px auto' }} />
                  <p style={{ fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>Notifications are turned off</p>
                  <p style={{ fontSize: '12px', margin: '0 0 14px 0' }}>Enable Notifications in Settings to get alerts for the latest services and items.</p>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setNotificationsModalOpen(false);
                      setSettingsModalOpen(true);
                    }}
                    style={{ backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Open Settings
                  </button>
                </div>
              ) : visiblePostNotifications.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748b' }}>
                  <Bell style={{ width: '34px', height: '34px', color: '#cbd5e1', margin: '0 auto 10px auto' }} />
                  <p style={{ fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>No notifications</p>
                  <p style={{ fontSize: '12px', margin: 0 }}>New service and market item posts will appear here with a glowing bell alert.</p>
                </div>
              ) : (
                visiblePostNotifications.map((notif) => {
                  const isUnread = !readNotifIds.includes(notif.id);
                  return (
                    <div
                      key={notif.id}
                      onClick={() => {
                        playClickSound();
                        markNotifAsRead(notif.id);
                        setNotificationsModalOpen(false);
                        if (notif.kind === 'service') {
                          const targetSvc = services.find(s => s.id === notif.refId);
                          if (targetSvc) {
                            const lat = Number(targetSvc.lat);
                            const lng = Number(targetSvc.lng);
                            if (isFinite(lat) && isFinite(lng) && mapInstanceRef.current) {
                              try { mapInstanceRef.current.flyTo([lat, lng], 15, { animate: true, duration: 1.0 }); } catch {}
                            }
                            setSelectedServiceProfile(targetSvc);
                          }
                        } else {
                          const targetItem = marketListings.find(m => m.id === notif.refId);
                          if (targetItem) {
                            handleViewListingOnMap(targetItem);
                          }
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px 12px',
                        borderRadius: '14px',
                        backgroundColor: isUnread ? '#fffbeb' : '#f8fafc',
                        border: isUnread ? '1.5px solid #fcd34d' : '1px solid #e2e8f0',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {notif.image ? (
                        <img
                          src={notif.image}
                          alt={notif.title}
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: notif.kind === 'service' ? '50%' : '10px',
                            objectFit: 'cover',
                            border: notif.kind === 'service' ? '2px solid #2563eb' : '2px solid #059669',
                            flexShrink: 0
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: notif.kind === 'service' ? '50%' : '10px',
                            backgroundColor: notif.kind === 'service' ? '#dbeafe' : '#d1fae5',
                            color: notif.kind === 'service' ? '#2563eb' : '#059669',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          {notif.kind === 'service' ? <Briefcase style={{ width: '18px', height: '18px' }} /> : <ShoppingBag style={{ width: '18px', height: '18px' }} />}
                        </div>
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, padding: '1px 7px', borderRadius: '9999px', backgroundColor: notif.kind === 'service' ? '#dbeafe' : '#d1fae5', color: notif.kind === 'service' ? '#1d4ed8' : '#047857' }}>
                            {notif.kind === 'service' ? 'New Service' : 'New Item'}
                          </span>
                          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>
                            {formatRelativeNotifTime(notif.createdAt)}
                          </span>
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {notif.title}
                        </div>
                        <div style={{ fontSize: '11px', color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {notif.subtitle}
                        </div>
                        <div style={{ fontSize: '10px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '3px', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <MapPin style={{ width: '10px', height: '10px', flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{notif.location}</span>
                        </div>
                      </div>
                      {isUnread && (
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#f59e0b', flexShrink: 0 }} />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playClickSound();
                          clearSingleNotification(notif.id);
                        }}
                        title="Clear notification"
                        aria-label="Clear notification"
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '8px',
                          backgroundColor: '#ffffff',
                          color: '#64748b',
                          border: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          flexShrink: 0,
                          padding: 0
                        }}
                      >
                        <X style={{ width: '13px', height: '13px' }} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SEARCHED LOCATION ITEMS & SERVICES MODAL */}
      {searchedLocationResultsOpen && searchedAreaFilter && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(6px)', zIndex: 2880, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '500px', maxHeight: '84vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)', animation: 'bounceIn 0.3s ease-out', boxSizing: 'border-box' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', backgroundColor: '#f8fafc' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase' }}>Available in Searched Location</div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {searchedAreaFilter.shortName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSearchedLocationResultsOpen(false);
                }}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            {/* Category Tabs */}
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', gap: '6px' }}>
              {[
                { key: 'all', label: `All (${searchedAreaServices.length + searchedAreaMarketItems.length})` },
                { key: 'services', label: `Services (${searchedAreaServices.length})` },
                { key: 'market', label: `Items (${searchedAreaMarketItems.length})` }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSearchedResultsTab(tab.key as 'all' | 'services' | 'market');
                  }}
                  style={{
                    flex: 1,
                    padding: '7px 8px',
                    borderRadius: '10px',
                    border: searchedResultsTab === tab.key ? '1px solid #0f172a' : '1px solid #e2e8f0',
                    backgroundColor: searchedResultsTab === tab.key ? '#0f172a' : '#f8fafc',
                    color: searchedResultsTab === tab.key ? '#ffffff' : '#475569',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {(searchedResultsTab === 'all' || searchedResultsTab === 'services') && searchedAreaServices.map((service) => {
                const isOwner = Boolean(service.userId && service.userId === (currentUid || auth.currentUser?.uid));
                const isGig = isGigPostItem(service);
                return (
                <div
                  key={`sa_svc_${service.id}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
                >
                  {(() => {
                    const effectiveSearchSvcLogo = (isOwner && userProfile.selfieUrl) ? userProfile.selfieUrl : service.providerLogo;
                    const isSearchSvcVerified = isOwnerVerifiedBadge(service.userId, service.providerVerified);
                    return (
                      <div style={{ position: 'relative', width: '40px', height: '40px', flexShrink: 0 }}>
                        {effectiveSearchSvcLogo ? (
                          <img src={effectiveSearchSvcLogo} alt={service.name} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #2563eb', display: 'block' }} />
                        ) : (
                          <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '13px' }}>
                            {service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        {isSearchSvcVerified && renderGreenVerifiedBadge(14, -2)}
                      </div>
                    );
                  })()}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{service.name}</span>
                      <span style={{ fontSize: '10px', fontWeight: 700, backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '1px 6px', borderRadius: '9999px', flexShrink: 0 }}>{service.trade}</span>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {service.location}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setSearchedLocationResultsOpen(false);
                        setSelectedServiceProfile(service);
                      }}
                      style={{ padding: '6px 9px', borderRadius: '8px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      View
                    </button>
                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setSearchedLocationResultsOpen(false);
                          if (isGig) {
                            handleApplyToGig(service);
                          } else {
                            handleHireService(service);
                          }
                        }}
                        style={{ padding: '6px 9px', borderRadius: '8px', backgroundColor: isGig ? '#2563eb' : '#0f172a', color: '#ffffff', border: 'none', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {isGig ? 'Apply' : 'Hire'}
                      </button>
                    )}
                  </div>
                </div>
                );
              })}

              {(searchedResultsTab === 'all' || searchedResultsTab === 'market') && searchedAreaMarketItems.map((item) => {
                const isMarketOwner = Boolean(item.userId && item.userId === (currentUid || auth.currentUser?.uid));
                const marketSellerLogo = (isMarketOwner && userProfile.selfieUrl) ? userProfile.selfieUrl : item.providerLogo;
                const displayPrice = item.priceOrReward
                  ? formatPriceWithCurrencySymbol(item.priceOrReward, activeCurrency, item.currencyCode)
                  : '';
                return (
                  <div
                    key={`sa_mkt_${item.id}`}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #d1fae5' }}
                  >
                    <div style={{ position: 'relative', width: '42px', height: '42px', flexShrink: 0 }}>
                      {item.images && item.images.length > 0 ? (
                        <img src={item.images[0]} alt={item.title} style={{ width: '42px', height: '42px', borderRadius: '10px', objectFit: 'cover', border: '2px solid #059669', display: 'block' }} />
                      ) : (
                        <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <ShoppingBag style={{ width: '18px', height: '18px' }} />
                        </div>
                      )}
                      {marketSellerLogo && (
                        <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '18px', height: '18px' }}>
                          <img
                            src={marketSellerLogo}
                            alt={item.providerName || 'Seller'}
                            style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid #ffffff', backgroundColor: '#ffffff', boxShadow: '0 1px 4px rgba(15, 23, 42, 0.3)', display: 'block' }}
                          />
                          {isOwnerVerifiedBadge(item.userId, item.providerVerified) && renderGreenVerifiedBadge(11, -3)}
                        </div>
                      )}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                        {displayPrice && (
                          <span style={{ fontSize: '10px', fontWeight: 800, backgroundColor: '#d1fae5', color: '#047857', padding: '1px 6px', borderRadius: '9999px', flexShrink: 0 }}>{displayPrice}</span>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.category} • {item.location}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setSearchedLocationResultsOpen(false);
                          handleViewListingOnMap(item);
                        }}
                        style={{ padding: '6px 9px', borderRadius: '8px', backgroundColor: '#059669', color: '#ffffff', border: 'none', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Map
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setSearchedLocationResultsOpen(false);
                          setSelectedMarketListing(item);
                        }}
                        style={{ padding: '6px 9px', borderRadius: '8px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        View
                      </button>
                    </div>
                  </div>
                );
              })}

              {((searchedResultsTab === 'all' && searchedAreaServices.length === 0 && searchedAreaMarketItems.length === 0) ||
                (searchedResultsTab === 'services' && searchedAreaServices.length === 0) ||
                (searchedResultsTab === 'market' && searchedAreaMarketItems.length === 0)) && (
                <div style={{ textAlign: 'center', padding: '28px 16px', color: '#64748b' }}>
                  <p style={{ fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>Nothing listed in {searchedAreaFilter.shortName} yet</p>
                  <p style={{ fontSize: '12px', margin: 0 }}>Try increasing your miles radius or searching another nearby city.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE REFERRAL / MARKET LISTING CONFIRMATION MODAL */}
      {marketListingToDelete && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', zIndex: 2850, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', textAlign: 'center', boxSizing: 'border-box' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <Trash2 style={{ width: '28px', height: '28px' }} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>Delete Listing?</h3>
            <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Remove <strong>{marketListingToDelete.title}</strong> from Market?
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                disabled={isDeletingMarketListing}
                onClick={() => {
                  playClickSound();
                  setMarketListingToDelete(null);
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Keep
              </button>
              <button
                type="button"
                disabled={isDeletingMarketListing}
                onClick={() => {
                  playClickSound();
                  handleConfirmDeleteMarketListing();
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                {isDeletingMarketListing ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} /> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONGRATULATIONS: PROOF OF PAYMENT SUBMITTED POP-UP MODAL */}
      {paymentProofCongratModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(7px)', zIndex: 3100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px', padding: '26px 22px', boxShadow: '0 25px 60px -12px rgba(0,0,0,0.35)', textAlign: 'center', boxSizing: 'border-box', position: 'relative' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto', boxShadow: '0 8px 20px rgba(22, 163, 74, 0.25)' }}>
              <Sparkles style={{ width: '32px', height: '32px' }} />
            </div>

            <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0' }}>
              Congratulations! 🎉
            </h3>
            <p style={{ fontSize: '14px', fontWeight: 700, color: '#059669', margin: '0 0 10px 0' }}>
              Proof of Payment Submitted Successfully
            </p>

            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px', textAlign: 'left', marginBottom: '16px', fontSize: '13px', lineHeight: 1.5, color: '#334155' }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Your monthly subscription fee payment proof has been forwarded to your referrer for verification.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '10px 12px', color: '#1d4ed8', fontWeight: 700, fontSize: '12.5px' }}>
                <Clock style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                <span>Review takes about 12 hours</span>
              </div>
            </div>

            <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 20px 0', lineHeight: 1.4 }}>
              Your account status will automatically activate as soon as your referrer verifies the transfer documents.
            </p>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setPaymentProofCongratModalOpen(false);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(15, 23, 42, 0.25)' }}
            >
              Great, Understood!
            </button>
          </div>
        </div>
      )}
      {purchasedItemRemovalModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(7px)', zIndex: 2900, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 25px 55px -12px rgba(0,0,0,0.35)', textAlign: 'center', boxSizing: 'border-box', position: 'relative' }}>
            <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px auto' }}>
              <ShoppingBag style={{ width: '30px', height: '30px' }} />
            </div>

            <h3 style={{ fontSize: '19px', fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0' }}>
              Item Purchased!
            </h3>
            <p style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', margin: '0 0 14px 0', lineHeight: 1.4 }}>
              Do you want to remove this item from the map and app?
            </p>

            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '12px', display: 'flex', alignItems: 'center', gap: '12px', textAlign: 'left', marginBottom: '14px' }}>
              {purchasedItemRemovalModal.image ? (
                <img
                  src={purchasedItemRemovalModal.image}
                  alt={purchasedItemRemovalModal.itemTitle}
                  style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0, border: '1px solid #e2e8f0' }}
                />
              ) : (
                <div style={{ width: '48px', height: '48px', borderRadius: '10px', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <ShoppingBag style={{ width: '22px', height: '22px' }} />
                </div>
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {purchasedItemRemovalModal.itemTitle}
                </div>
                {purchasedItemRemovalModal.price ? (
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#059669', marginTop: '2px' }}>
                    {purchasedItemRemovalModal.price}
                  </div>
                ) : (
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    Market Item
                  </div>
                )}
              </div>
            </div>

            <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 18px 0', lineHeight: 1.45, textAlign: 'left' }}>
              • Choose <strong>"Remove"</strong> if this item is sold and out of stock so other users no longer see it on the map or Market.<br />
              • Choose <strong>"Keep"</strong> if you still have more units in stock and wish to keep it listed.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                disabled={isRemovingPurchasedItem}
                onClick={handleConfirmRemovePurchasedItem}
                style={{ width: '100%', padding: '12px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)' }}
              >
                {isRemovingPurchasedItem ? (
                  <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} />
                ) : (
                  <>
                    <Trash2 style={{ width: '15px', height: '15px' }} /> Yes, Remove from Map &amp; App
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isRemovingPurchasedItem}
                onClick={handleKeepPurchasedItem}
                style={{ width: '100%', padding: '11px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                No, Keep on Map &amp; App
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN ITEM IMAGE VIEWER (LIGHTBOX SLIDESHOW & ZOOM) */}
      {fullScreenItemViewer && (() => {
        const imgs = fullScreenItemViewer.images;
        const safeIdx = imgs.length > 0 ? fullScreenItemViewer.index % imgs.length : 0;
        const currentSrc = imgs[safeIdx];
        return (
          <div
            onClick={() => {
              playClickSound();
              setFullScreenItemViewer(null);
            }}
            style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(2, 6, 23, 0.94)', backdropFilter: 'blur(8px)', zIndex: 3300, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '16px', boxSizing: 'border-box' }}
          >
            {/* Top Controls */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', color: '#ffffff', flexWrap: 'wrap' }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: '#ffffff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {fullScreenItemViewer.title}
                  </h3>
                  {fullScreenItemViewer.price && (
                    <span style={{ backgroundColor: '#059669', color: '#ffffff', fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '9999px' }}>
                      {fullScreenItemViewer.price}
                    </span>
                  )}
                </div>
                {imgs.length > 1 && (
                  <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px' }}>
                    Photo {safeIdx + 1} of {imgs.length}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setFullScreenItemZoom(z => Math.max(1, Math.round((z - 0.5) * 10) / 10));
                  }}
                  style={{ width: '34px', height: '34px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.14)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  title="Zoom Out"
                >
                  <ZoomOut style={{ width: '16px', height: '16px' }} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setFullScreenItemZoom(1);
                  }}
                  style={{ height: '34px', padding: '0 10px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.14)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  title="Reset Zoom"
                >
                  {Math.round(fullScreenItemZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setFullScreenItemZoom(z => Math.min(3, Math.round((z + 0.5) * 10) / 10));
                  }}
                  style={{ width: '34px', height: '34px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.14)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  title="Zoom In"
                >
                  <ZoomIn style={{ width: '16px', height: '16px' }} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setFullScreenItemViewer(null);
                  }}
                  style={{ width: '34px', height: '34px', borderRadius: '10px', backgroundColor: '#ef4444', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  title="Close Full Screen"
                >
                  <X style={{ width: '18px', height: '18px' }} />
                </button>
              </div>
            </div>

            {/* Center Full-Screen Image */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', margin: '12px 0' }}
            >
              {currentSrc && (
                <img
                  src={currentSrc}
                  alt={fullScreenItemViewer.title}
                  onClick={() => {
                    playClickSound();
                    setFullScreenItemZoom(z => (z > 1 ? 1 : 1.75));
                  }}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    borderRadius: '12px',
                    transform: `scale(${fullScreenItemZoom})`,
                    transition: 'transform 0.2s ease',
                    cursor: fullScreenItemZoom > 1 ? 'zoom-out' : 'zoom-in',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
                  }}
                />
              )}

              {imgs.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setFullScreenItemZoom(1);
                      setFullScreenItemViewer(prev => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null);
                    }}
                    style={{ position: 'fixed', left: '16px', top: '50%', transform: 'translateY(-50%)', width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.78)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 5 }}
                    aria-label="Previous photo"
                  >
                    <ChevronLeft style={{ width: '22px', height: '22px' }} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setFullScreenItemZoom(1);
                      setFullScreenItemViewer(prev => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null);
                    }}
                    style={{ position: 'fixed', right: '16px', top: '50%', transform: 'translateY(-50%)', width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(15, 23, 42, 0.78)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 5 }}
                    aria-label="Next photo"
                  >
                    <ChevronRight style={{ width: '22px', height: '22px' }} />
                  </button>
                </>
              )}
            </div>

            {/* Bottom Thumbnails */}
            {imgs.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}
              >
                {imgs.map((thumb, idx) => (
                  <img
                    key={idx}
                    src={thumb}
                    alt={`Full screen thumbnail ${idx + 1}`}
                    onClick={() => {
                      playClickSound();
                      setFullScreenItemZoom(1);
                      setFullScreenItemViewer(prev => prev ? { ...prev, index: idx } : null);
                    }}
                    style={{
                      width: '56px',
                      height: '44px',
                      objectFit: 'cover',
                      borderRadius: '8px',
                      border: idx === safeIdx ? '2.5px solid #10b981' : '1.5px solid rgba(255,255,255,0.3)',
                      opacity: idx === safeIdx ? 1 : 0.6,
                      cursor: 'pointer'
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* SUBSCRIPTION MONTHLY FEE CUSTOMIZATION MODAL */}
      {subscriptionFeeModalOpen && (
        <div
          onClick={() => {
            playClickSound();
            setSubscriptionFeeModalOpen(false);
          }}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(6px)', zIndex: 3650, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '22px', width: '100%', maxWidth: '380px', padding: '22px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', animation: 'bounceIn 0.3s ease-out', boxSizing: 'border-box' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Set Monthly Subscription Fee ({activeCurrency.code})
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSubscriptionFeeModalOpen(false);
                }}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
              >
                <X style={{ width: '18px', height: '18px' }} />
              </button>
            </div>
            <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 14px 0' }}>
              Customize the monthly profit earned per approved active referral subscription.
            </p>
            <input
              type="number"
              min="0"
              step="any"
              value={tempFeeInput}
              onChange={(e) => setTempFeeInput(e.target.value)}
              placeholder="e.g. 15.00"
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', boxSizing: 'border-box', marginBottom: '14px' }}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCustomSubMonthlyFee(0);
                  localStorage.removeItem('osm_custom_sub_fee');
                  setSubscriptionFeeModalOpen(false);
                }}
                style={{ flex: 1, padding: '10px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              >
                Reset Default
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  const val = parseFloat(tempFeeInput);
                  if (!isNaN(val) && val >= 0) {
                    setCustomSubMonthlyFee(val);
                    localStorage.setItem('osm_custom_sub_fee', String(val));
                  }
                  setSubscriptionFeeModalOpen(false);
                }}
                style={{ flex: 1, padding: '10px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              >
                Save Fee
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FEATURE INFORMATION EXPLANATION MODAL */}
      {activeFeatureInfo && (() => {
        const info = FEATURE_INFO_MAP[activeFeatureInfo];
        return (
          <div
            onClick={() => {
              playClickSound();
              setActiveFeatureInfo(null);
            }}
            style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.58)', backdropFilter: 'blur(6px)', zIndex: 3650, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.32)', animation: 'bounceIn 0.3s ease-out', boxSizing: 'border-box', position: 'relative' }}
            >
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setActiveFeatureInfo(null);
                }}
                style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
                title="Close"
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '14px', backgroundColor: info.bgTint, color: info.accentColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Info style={{ width: '22px', height: '22px' }} />
                </div>
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: info.accentColor }}>
                    {info.badge}
                  </span>
                  <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', margin: '1px 0 0 0' }}>
                    {info.title}
                  </h3>
                </div>
              </div>

              <p style={{ fontSize: '13px', color: '#334155', lineHeight: 1.55, margin: '0 0 14px 0' }}>
                {info.description}
              </p>

              <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
                {info.highlights.map((bullet, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                    <CheckCircle2 style={{ width: '15px', height: '15px', color: info.accentColor, flexShrink: 0, marginTop: '2px' }} />
                    <span>{bullet}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setActiveFeatureInfo(null);
                }}
                style={{ width: '100%', padding: '11px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Got It
              </button>
            </div>
          </div>
        );
      })()}

      {/* FIXED 2D BOLT-STYLE WHITE BOTTOM NAVIGATION BAR (GiGs strictly in the middle) */}
      {!hideBottomNav && (() => {
        const isRegisteredMember = Boolean(currentUid && userProfile.isVerified && !userProfile.accountDisabled && !isReferralRejectedGate);
        const handleNavClick = (tab: 'seekers' | 'referrals' | 'gigs' | 'market' | 'profile') => {
          playClickSound();
          if (tab !== 'profile' && !isRegisteredMember) {
            setRegistrationGateNotice(
              isReferralRejectedGate
                ? 'Verification rejected: Please resubmit your face selfie or ID documents before using the app.'
                : userProfile.accountDisabled
                  ? 'Your account is currently disabled. You can re-enable it anytime below or in Settings.'
                  : 'Registration required: Please register or sign in and complete verification before using the app.'
            );
            setActiveTab('profile');
            return;
          }
          if (tab === 'gigs') {
            if (activeTab === 'gigs') {
              setNearbyGigsDrawerOpen(prev => !prev);
            } else {
              setActiveTab('gigs');
              setNearbyGigsDrawerOpen(true);
            }
            return;
          }
          setNearbyGigsDrawerOpen(false);
          setActiveTab(tab);
        };
        const blackPrimary = '#000000';
        const blackSecondary = '#3f3f46';
        const monochromeSoft = '#d4d4d8';

        const navTabs: Array<{
          id: 'seekers' | 'referrals' | 'gigs' | 'market' | 'profile';
          label: string;
          locked: boolean;
        }> = [
          { id: 'seekers', label: 'Seekers', locked: !isRegisteredMember },
          { id: 'referrals', label: 'Referrals', locked: !isRegisteredMember },
          { id: 'gigs', label: 'GiGs', locked: !isRegisteredMember },
          { id: 'market', label: 'Market', locked: !isRegisteredMember },
          { id: 'profile', label: 'Profile', locked: false }
        ];

        const renderBolt2DIcon = (id: 'seekers' | 'referrals' | 'gigs' | 'market' | 'profile', active: boolean) => {
          const primary = blackPrimary;
          const accent = active ? blackSecondary : '#52525b';
          const soft = active ? '#e4e4e7' : monochromeSoft;

          const renderNavCountBadge = (
            count: number,
            bgColor: string,
            label: string,
            topOffset = '-7px',
            rightOffset = '-11px'
          ) => {
            if (!currentUid || count <= 0) return null;
            const badgeText = count > 99 ? '99+' : String(count);
            return (
              <span
                title={label}
                aria-label={label}
                style={{
                  position: 'absolute',
                  top: topOffset,
                  right: rightOffset,
                  minWidth: '17px',
                  height: '17px',
                  padding: '0 4px',
                  borderRadius: '9999px',
                  backgroundColor: bgColor,
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 800,
                  lineHeight: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1.5px solid #ffffff',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.3)',
                  boxSizing: 'border-box',
                  fontVariantNumeric: 'tabular-nums',
                  pointerEvents: 'none',
                  zIndex: 5
                }}
              >
                {badgeText}
              </span>
            );
          };

          if (id === 'seekers') {
            const pendingSeekersCount = pendingSeekerHireRequests.length;
            return (
              <div style={{ position: 'relative', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                  <circle cx="16.5" cy="8.5" r="3" fill={accent} />
                  <path d="M14.2 18.5c.3-2.5 2-4.2 4.3-4.2 1.8 0 3.2 1 3.5 3.1.1.6-.4 1.1-1 1.1h-6.8z" fill={accent} />
                  <circle cx="9.2" cy="8" r="3.4" fill={primary} />
                  <path d="M3 18.2c.2-3.1 2.7-5.1 6.2-5.1s6 2 6.2 5.1c0 .7-.5 1.3-1.2 1.3H4.2c-.7 0-1.2-.6-1.2-1.3z" fill={primary} />
                </svg>
                {renderNavCountBadge(
                  pendingSeekersCount,
                  '#dc2626',
                  `${pendingSeekersCount} pending seeker request${pendingSeekersCount === 1 ? '' : 's'}`
                )}
              </div>
            );
          }

          if (id === 'referrals') {
            const pendingReferralsCount = joinedReferrals.filter(
              r => String(r.status || '').trim().toLowerCase() === 'pending'
            ).length;
            return (
              <div style={{ position: 'relative', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                  <path d="M8.5 11.1L15.4 7.3M8.5 12.9l6.9 3.8" stroke={primary} strokeWidth="2.2" strokeLinecap="round" />
                  <circle cx="17.2" cy="6.2" r="3.1" fill={primary} />
                  <circle cx="17.2" cy="17.8" r="3.1" fill={primary} />
                  <circle cx="6.5" cy="12" r="3.4" fill={primary} />
                  <circle cx="6.5" cy="12" r="1.2" fill="#ffffff" />
                </svg>
                {renderNavCountBadge(
                  pendingReferralsCount,
                  '#dc2626',
                  `${pendingReferralsCount} pending referral${pendingReferralsCount === 1 ? '' : 's'}`
                )}
              </div>
            );
          }

          if (id === 'gigs') {
            const pendingGigsCount = incomingGigApplications.filter(
              a => String(a.status || '').trim().toLowerCase() === 'pending'
            ).length;
            return (
              <div style={{ position: 'relative', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg viewBox="0 0 24 24" style={{ width: '36px', height: '36px', display: 'block' }} aria-hidden="true">
                  <path d="M3.5 6.8l5.3-2.1 6.4 2.1 5.3-2.1v12.5l-5.3 2.1-6.4-2.1-5.3 2.1V6.8z" fill={soft} />
                  <path d="M8.8 4.7l6.4 2.1v12.5l-6.4-2.1V4.7z" fill={monochromeSoft} />
                  <path d="M12 4.2c-2.6 0-4.6 2-4.6 4.5 0 3.2 3.8 6.9 4.3 7.4.2.2.5.2.7 0 .5-.5 4.2-4.2 4.2-7.4 0-2.5-2-4.5-4.6-4.5z" fill={primary} />
                  <circle cx="12" cy="8.7" r="1.7" fill="#ffffff" />
                </svg>
                {renderNavCountBadge(
                  pendingGigsCount,
                  '#dc2626',
                  `${pendingGigsCount} pending GiG application${pendingGigsCount === 1 ? '' : 's'}`,
                  '-4px',
                  '-8px'
                )}
              </div>
            );
          }

          if (id === 'market') {
            return (
              <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
                <rect x="4.5" y="10.2" width="15" height="9.3" rx="2" fill={soft} />
                <rect x="9.6" y="13.8" width="4.8" height="5.7" rx="1.1" fill={primary} />
                <path d="M3.2 8.2L5 4.5h14l1.8 3.7c.4.9-.2 2-1.2 2h-.4c-.9 0-1.6-.6-1.8-1.4-.2.8-.9 1.4-1.8 1.4s-1.6-.6-1.8-1.4c-.2.8-.9 1.4-1.8 1.4s-1.6-.6-1.8-1.4c-.2.8-.9 1.4-1.8 1.4s-1.6-.6-1.8-1.4c-.2.8-.9 1.4-1.8 1.4h-.4c-1 0-1.6-1.1-1.2-2z" fill={primary} />
              </svg>
            );
          }

          if (userProfile.selfieUrl) {
            return (
              <div style={{ position: 'relative', width: '26px', height: '26px' }}>
                <img
                  src={userProfile.selfieUrl}
                  alt="Profile"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    display: 'block',
                    border: active ? '2px solid #000000' : '1.5px solid #a1a1aa',
                    boxSizing: 'border-box'
                  }}
                />
                {isUserProfileVerifiedBadge && renderGreenVerifiedBadge(13, -3)}
              </div>
            );
          }

          return (
            <svg viewBox="0 0 24 24" style={{ width: '24px', height: '24px', display: 'block' }} aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill={soft} />
              <circle cx="12" cy="9.2" r="3.2" fill={primary} />
              <path d="M6.4 18.2c.9-2.5 3.1-3.9 5.6-3.9s4.7 1.4 5.6 3.9c-1.5 1.4-3.5 2.3-5.6 2.3s-4.1-.9-5.6-2.3z" fill={primary} />
            </svg>
          );
        };

        return (
          <nav
            style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              height: '72px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #e5e7eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              zIndex: 1600
            }}
          >
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavClick(tab.id)}
                  style={{
                    flex: 1,
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    opacity: tab.locked ? 0.45 : 1,
                    transition: 'transform 0.15s ease, opacity 0.15s ease',
                    padding: '6px 4px',
                    position: 'relative'
                  }}
                  title={tab.locked ? `Register & verify to unlock ${tab.label}` : tab.label}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: tab.id === 'gigs' ? '4px 12px' : '4px 14px',
                      borderRadius: tab.id === 'gigs' ? '16px' : '12px',
                      backgroundColor: tab.id === 'gigs' ? (isActive ? '#e2e8f0' : '#ffffff') : (isActive ? '#f1f5f9' : 'transparent'),
                      boxShadow: tab.id === 'gigs' ? '0 -2px 10px rgba(0, 0, 0, 0.08)' : 'none',
                      marginTop: tab.id === 'gigs' ? '-12px' : '0',
                      border: tab.id === 'gigs' ? '1px solid #e5e7eb' : 'none',
                      transition: 'background-color 0.15s ease'
                    }}
                  >
                    {renderBolt2DIcon(tab.id, isActive)}
                  </div>
                  <span
                    style={{
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                      fontSize: tab.id === 'gigs' ? '11.5px' : '11px',
                      fontWeight: (isActive || tab.id === 'gigs') ? 700 : 600,
                      color: '#000000',
                      letterSpacing: '0.01em',
                      lineHeight: 1.15
                    }}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </nav>
        );
      })()}
    </div>
  );
}
