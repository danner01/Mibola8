import { supabase } from './supabase';

export interface Profile {
  id: string;
  display_name: string;
  nickname: string | null;
  emoji: string | null;
  color: string | null;
  updated_at?: string;
}

export interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  responded_at: string | null;
}

export type RelationDirection = 'friend' | 'incoming' | 'outgoing';

export interface Relation extends FriendshipRow {
  direction: RelationDirection;
  otherId: string;
  profile?: Profile;
}

export interface SocialResult {
  ok: boolean;
  reason?: string;
  status?: 'pending' | 'friend';
}

function client() {
  return supabase;
}

function sanitize(term: string): string {
  return term.replace(/[(),%]/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function ensureProfile(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<Profile | null> {
  const sb = client();
  if (!sb) return null;
  const { data: existing } = await sb
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (existing) return existing as Profile;

  const displayName =
    (typeof user.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name
      : '') ||
    (user.email ? user.email.split('@')[0] : 'Jugador');

  const { data, error } = await sb
    .from('profiles')
    .insert({ id: user.id, display_name: displayName, emoji: '🎱', color: '#2ee6a6' })
    .select('*')
    .single();
  if (error) return null;
  return data as Profile;
}

export async function updateProfile(
  id: string,
  patch: { display_name: string; nickname?: string; emoji: string; color: string },
): Promise<SocialResult> {
  const sb = client();
  if (!sb) return { ok: false, reason: 'Supabase no está configurado.' };
  const { error } = await sb
    .from('profiles')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id);
  return error ? { ok: false, reason: error.message } : { ok: true };
}

export async function searchProfiles(term: string, excludeId: string): Promise<Profile[]> {
  const sb = client();
  if (!sb) return [];
  const q = sanitize(term);
  let query = sb
    .from('profiles')
    .select('*')
    .neq('id', excludeId)
    .order('display_name', { ascending: true })
    .limit(15);
  if (q) {
    query = query.or(`display_name.ilike.%${q}%,nickname.ilike.%${q}%`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function getProfilesByIds(ids: string[]): Promise<Profile[]> {
  const sb = client();
  if (!sb || ids.length === 0) return [];
  const { data, error } = await sb.from('profiles').select('*').in('id', ids);
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function listRelations(userId: string): Promise<Relation[]> {
  const sb = client();
  if (!sb) return [];
  const { data, error } = await sb
    .from('friendships')
    .select('*')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as FriendshipRow[];
  const otherIds = Array.from(
    new Set(rows.map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id))),
  );
  const profiles = await getProfilesByIds(otherIds);
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((row) => {
    const iAmRequester = row.requester_id === userId;
    const otherId = iAmRequester ? row.addressee_id : row.requester_id;
    const direction: RelationDirection =
      row.status === 'accepted' ? 'friend' : iAmRequester ? 'outgoing' : 'incoming';
    return { ...row, direction, otherId, profile: byId.get(otherId) };
  });
}

export async function sendFriendRequest(
  userId: string,
  addresseeId: string,
): Promise<SocialResult> {
  const sb = client();
  if (!sb) return { ok: false, reason: 'Supabase no está configurado.' };
  if (userId === addresseeId) return { ok: false, reason: 'No podés agregarte a vos mismo.' };

  const { data: mine } = await sb
    .from('friendships')
    .select('*')
    .eq('requester_id', userId)
    .eq('addressee_id', addresseeId)
    .maybeSingle();
  const existing =
    (mine as FriendshipRow | null) ??
    ((
      await sb
        .from('friendships')
        .select('*')
        .eq('requester_id', addresseeId)
        .eq('addressee_id', userId)
        .maybeSingle()
    ).data as FriendshipRow | null);

  if (existing) {
    if (existing.status === 'accepted') return { ok: true, status: 'friend' };
    if (existing.status === 'pending') {
      if (existing.requester_id === userId) return { ok: true, status: 'pending' };
      const { error } = await sb
        .from('friendships')
        .update({ status: 'accepted', responded_at: new Date().toISOString() })
        .eq('id', existing.id);
      return error ? { ok: false, reason: error.message } : { ok: true, status: 'friend' };
    }
    if (existing.requester_id === userId) {
      const { error } = await sb
        .from('friendships')
        .update({ status: 'pending', responded_at: null })
        .eq('id', existing.id);
      return error ? { ok: false, reason: error.message } : { ok: true, status: 'pending' };
    }
    const { error: deleteError } = await sb.from('friendships').delete().eq('id', existing.id);
    if (deleteError) return { ok: false, reason: deleteError.message };
    const { error: insertError } = await sb
      .from('friendships')
      .insert({ requester_id: userId, addressee_id: addresseeId, status: 'pending' });
    return insertError ? { ok: false, reason: insertError.message } : { ok: true, status: 'pending' };
  }

  const { error } = await sb
    .from('friendships')
    .insert({ requester_id: userId, addressee_id: addresseeId, status: 'pending' });
  return error ? { ok: false, reason: error.message } : { ok: true, status: 'pending' };
}

export async function respondFriendRequest(id: string, accept: boolean): Promise<SocialResult> {
  const sb = client();
  if (!sb) return { ok: false, reason: 'Supabase no está configurado.' };
  const { error } = await sb
    .from('friendships')
    .update({
      status: accept ? 'accepted' : 'declined',
      responded_at: new Date().toISOString(),
    })
    .eq('id', id);
  return error ? { ok: false, reason: error.message } : { ok: true };
}

export async function removeFriendship(id: string): Promise<SocialResult> {
  const sb = client();
  if (!sb) return { ok: false, reason: 'Supabase no está configurado.' };
  const { error } = await sb.from('friendships').delete().eq('id', id);
  return error ? { ok: false, reason: error.message } : { ok: true };
}

export async function listPartnerIds(userId: string): Promise<Set<string>> {
  const sb = client();
  if (!sb) return new Set();
  const { data, error } = await sb
    .from('partners')
    .select('partner_id')
    .eq('owner_id', userId);
  if (error) throw error;
  return new Set(((data ?? []) as { partner_id: string }[]).map((r) => r.partner_id));
}

export async function setPartner(
  ownerId: string,
  partnerId: string,
  on: boolean,
): Promise<SocialResult> {
  const sb = client();
  if (!sb) return { ok: false, reason: 'Supabase no está configurado.' };
  if (on) {
    const { error } = await sb
      .from('partners')
      .upsert(
        { owner_id: ownerId, partner_id: partnerId },
        { onConflict: 'owner_id,partner_id', ignoreDuplicates: true },
      );
    return error ? { ok: false, reason: error.message } : { ok: true };
  }
  const { error } = await sb
    .from('partners')
    .delete()
    .eq('owner_id', ownerId)
    .eq('partner_id', partnerId);
  return error ? { ok: false, reason: error.message } : { ok: true };
}
