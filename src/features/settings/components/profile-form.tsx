'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { updateProfile } from '../actions';

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [name, setName] = useState(fullName);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="max-w-md space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await updateProfile({ fullName: name });
          if (!result.ok) toast.error(result.error);
          else toast.success('Perfil atualizado.');
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="profile-name">Nome</Label>
        <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-email">E-mail</Label>
        <Input id="profile-email" value={email} disabled />
        <p className="text-xs text-muted-foreground">O e-mail de acesso não pode ser alterado por aqui.</p>
      </div>
      <Button type="submit" disabled={pending || !name.trim()}>
        {pending ? 'Salvando…' : 'Salvar'}
      </Button>
    </form>
  );
}
