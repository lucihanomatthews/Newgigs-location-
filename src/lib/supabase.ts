import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface RuntimeSupabaseConfig {
  url?: string;
  publishableKey?: string;
}

function readWindowConfig(): RuntimeSupabaseConfig {
  if (typeof window === 'undefined') return {};
  const cfg = (window as any).__NEWGIGS_SUPABASE_CONFIG__;
  if (!cfg || typeof cfg !== 'object') return {};
  return {
    url: typeof cfg.url === 'string' ? cfg.url.trim() : '',
    publishableKey: typeof cfg.publishableKey === 'string' ? cfg.publishableKey.trim() : '',
  };
}

function sanitizePublicKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  return trimmed && !trimmed.startsWith('sb_secret_') ? trimmed : '';
}

const initialWindowConfig = readWindowConfig();
let supabaseUrl = (initialWindowConfig.url || import.meta.env.VITE_SUPABASE_URL || '').trim();
let supabasePublishableKey = sanitizePublicKey(
  initialWindowConfig.publishableKey ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    ''
);

function parseSupabaseHost(url: string): string {
  try {
    return url ? new URL(url).host : '';
  } catch {
    return '';
  }
}

export let missingSupabaseEnvVars: string[] = [
  ...(!supabaseUrl ? ['VITE_SUPABASE_URL'] : []),
  ...(!supabasePublishableKey ? ['VITE_SUPABASE_PUBLISHABLE_KEY'] : []),
];

export let supabaseHost = parseSupabaseHost(supabaseUrl);

export let isSupabaseConfigured = missingSupabaseEnvVars.length === 0;

export const SUPABASE_BUCKETS = {
  PROFILE_PICTURES: 'profile-pictures',
  DOCUMENTS: 'documents',
} as const;

let singletonClient: SupabaseClient | null = null;
let configFetchPromise: Promise<SupabaseClient | null> | null = null;

function createSingleton(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });
}

function applyConfig(url: string, key: string): SupabaseClient | null {
  const cleanUrl = url.trim();
  const cleanKey = sanitizePublicKey(key);
  supabaseUrl = cleanUrl;
  supabasePublishableKey = cleanKey;
  missingSupabaseEnvVars = [
    ...(!supabaseUrl ? ['VITE_SUPABASE_URL'] : []),
    ...(!supabasePublishableKey ? ['VITE_SUPABASE_PUBLISHABLE_KEY'] : []),
  ];
  supabaseHost = parseSupabaseHost(supabaseUrl);
  isSupabaseConfigured = missingSupabaseEnvVars.length === 0;
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!singletonClient) {
    singletonClient = createSingleton(supabaseUrl, supabasePublishableKey);
  }
  supabase = singletonClient;
  return singletonClient;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!singletonClient) {
    singletonClient = createSingleton(supabaseUrl, supabasePublishableKey);
  }
  return singletonClient;
}

export let supabase: SupabaseClient | null = getSupabaseClient();

export async function ensureSupabaseClient(): Promise<SupabaseClient | null> {
  if (singletonClient) {
    supabase = singletonClient;
    return singletonClient;
  }

  const winCfg = readWindowConfig();
  if (winCfg.url && winCfg.publishableKey) {
    const client = applyConfig(winCfg.url, winCfg.publishableKey);
    if (client) return client;
  }

  if (typeof fetch === 'undefined') {
    return null;
  }

  if (!configFetchPromise) {
    configFetchPromise = fetch('/api/supabase-config', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as RuntimeSupabaseConfig;
        if (data?.url && data?.publishableKey) {
          return applyConfig(data.url, data.publishableKey);
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        configFetchPromise = null;
      });
  }

  return configFetchPromise;
}

export async function checkSupabaseConnection(): Promise<{
  connected: boolean;
  missingEnvVars: string[];
  error?: string;
}> {
  const client = await ensureSupabaseClient();
  if (!client) {
    return {
      connected: false,
      missingEnvVars: missingSupabaseEnvVars,
      error: `Missing environment variables: ${missingSupabaseEnvVars.join(', ')}`,
    };
  }
  try {
    const { error } = await client.from('services').select('id').limit(1);
    if (error) {
      return {
        connected: false,
        missingEnvVars: [],
        error: error.message,
      };
    }
    return { connected: true, missingEnvVars: [] };
  } catch (err) {
    return {
      connected: false,
      missingEnvVars: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; contentType: string } {
  const [header, base64Data] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);base64/);
  const contentType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binary = atob(base64Data || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: contentType }), contentType };
}

function sanitizeStorageFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'file';
}

export async function uploadProfilePictureToStorage(
  userId: string,
  dataUrlOrUrl: string,
  fileName = 'selfie.jpg'
): Promise<string> {
  if (!supabase || !userId || !dataUrlOrUrl.startsWith('data:')) {
    return dataUrlOrUrl;
  }
  try {
    const { blob, contentType } = dataUrlToBlob(dataUrlOrUrl);
    const safeName = sanitizeStorageFileName(fileName);
    const path = `${userId}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage
      .from(SUPABASE_BUCKETS.PROFILE_PICTURES)
      .upload(path, blob, { contentType, upsert: true });

    if (error) {
      console.warn('Supabase Storage profile picture upload skipped:', error.message);
      return dataUrlOrUrl;
    }

    const { data: publicData } = supabase.storage
      .from(SUPABASE_BUCKETS.PROFILE_PICTURES)
      .getPublicUrl(path);

    return publicData?.publicUrl || dataUrlOrUrl;
  } catch (err) {
    console.warn('Supabase Storage profile picture upload error:', err);
    return dataUrlOrUrl;
  }
}

export async function uploadDocumentToStorage(
  userId: string,
  folder: 'id-documents' | 'payment-proofs' | 'market-images',
  dataUrlOrUrl: string,
  fileName: string,
  explicitContentType?: string
): Promise<string> {
  if (!supabase || !userId || !dataUrlOrUrl.startsWith('data:')) {
    return dataUrlOrUrl;
  }
  try {
    const { blob, contentType } = dataUrlToBlob(dataUrlOrUrl);
    const safeName = sanitizeStorageFileName(fileName);
    const path = `${userId}/${folder}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage
      .from(SUPABASE_BUCKETS.DOCUMENTS)
      .upload(path, blob, { contentType: explicitContentType || contentType, upsert: true });

    if (error) {
      console.warn('Supabase Storage document upload skipped:', error.message);
      return dataUrlOrUrl;
    }

    const { data: signedData, error: signedErr } = await supabase.storage
      .from(SUPABASE_BUCKETS.DOCUMENTS)
      .createSignedUrl(path, 60 * 60 * 24 * 365);

    if (!signedErr && signedData?.signedUrl) {
      return signedData.signedUrl;
    }

    const { data: publicData } = supabase.storage
      .from(SUPABASE_BUCKETS.DOCUMENTS)
      .getPublicUrl(path);

    return publicData?.publicUrl || dataUrlOrUrl;
  } catch (err) {
    console.warn('Supabase Storage document upload error:', err);
    return dataUrlOrUrl;
  }
}
