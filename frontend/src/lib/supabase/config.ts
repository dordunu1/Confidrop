export function getSupabaseUrl(): string | undefined {
  const url = import.meta.env.VITE_SUPABASE_URL;
  return typeof url === 'string' && url.trim() ? url.trim() : undefined;
}

export function getSupabaseAnonKey(): string | undefined {
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return typeof key === 'string' && key.trim() ? key.trim() : undefined;
}

export function getSupabasePublishKey(): string | undefined {
  const key = import.meta.env.VITE_SUPABASE_PUBLISH_KEY;
  return typeof key === 'string' && key.trim() ? key.trim() : undefined;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export function isSupabasePublishConfigured(): boolean {
  return isSupabaseConfigured() && Boolean(getSupabasePublishKey());
}
