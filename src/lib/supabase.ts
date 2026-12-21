import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const missingSupabaseEnvVars: string[] = [
  ...(!supabaseUrl ? ['VITE_SUPABASE_URL'] : []),
  ...(!supabasePublishableKey ? ['VITE_SUPABASE_PUBLISHABLE_KEY'] : []),
];

export const isSupabaseConfigured = missingSupabaseEnvVars.length === 0;

export const SUPABASE_BUCKETS = {
  PROFILE_PICTURES: 'profile-pictures',
  DOCUMENTS: 'documents',
} as const;

let singletonClient: SupabaseClient | null = null;

/**
 * Initializes the Supabase client once and reuses the singleton across the app.
 * Returns null if required environment variables are not yet configured.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!singletonClient) {
    singletonClient = createClient(supabaseUrl, supabasePublishableKey, {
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
  return singletonClient;
}

export const supabase: SupabaseClient | null = getSupabaseClient();

/**
 * Verifies live PostgreSQL connectivity via the configured Supabase project.
 */
export async function checkSupabaseConnection(): Promise<{
  connected: boolean;
  missingEnvVars: string[];
  error?: string;
}> {
  if (!supabase) {
    return {
      connected: false,
      missingEnvVars: missingSupabaseEnvVars,
      error: `Missing environment variables: ${missingSupabaseEnvVars.join(', ')}`,
    };
  }
  try {
    const { error } = await supabase.from('services').select('id').limit(1);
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

/**
 * Uploads a profile picture (selfie or provider avatar) to Supabase Storage.
 * Falls back to the original dataUrl if Supabase Storage is not yet configured.
 */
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

/**
 * Uploads an ID document, payment proof, or listing asset to Supabase Storage.
 * Falls back to the original dataUrl if Supabase Storage is not yet configured.
 */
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
