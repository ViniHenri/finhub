import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Member } from '@/core/types';

export interface Session {
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  householdId: string;
  householdName: string;
  members: Member[];
}

/**
 * Sessão completa do usuário (dedupe por request via React cache).
 * Redireciona para /login sem usuário e trata perfil ausente como erro duro —
 * o trigger de signup garante profile + household.
 */
export const requireSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, avatar_url, household_id, households(id, name)')
    .eq('id', user.id)
    .single();

  if (!profile?.household_id) {
    throw new Error('Perfil sem household — verifique o trigger handle_new_user');
  }

  const { data: memberRows } = await supabase
    .from('household_members')
    .select('user_id, role, profiles:user_id(full_name, avatar_url)')
    .eq('household_id', profile.household_id);

  const members: Member[] = (memberRows ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
    return {
      userId: m.user_id,
      role: m.role,
      fullName: p?.full_name ?? 'Membro',
      avatarUrl: p?.avatar_url ?? null,
    };
  });

  const household = profile.households as unknown as { id: string; name: string } | null;

  return {
    userId: user.id,
    email: user.email ?? '',
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url,
    householdId: profile.household_id,
    householdName: household?.name ?? 'Minha família',
    members,
  };
});
