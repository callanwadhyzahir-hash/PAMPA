'use client';

import { PageContainer } from '@/components/layout/page-container';
import { FrontDeskHome } from '@/components/home/front-desk-home';
import { TechnicianBench } from '@/components/home/technician-bench';
import { audiencesFor } from '@/lib/permissions';
import type { AuthUser } from '@/types/auth';

/**
 * Home for employees (no costs.read): each role lands on its own work screen.
 * Someone who sells and repairs sees both, the counter first.
 */
export function StaffHome({ user }: { user: AuthUser }) {
  const audiences = audiencesFor(user);
  const counter = audiences.includes('counter');
  const bench = audiences.includes('bench');
  const technicianName = `${user.firstName} ${user.lastName}`.trim();

  return (
    <PageContainer className="space-y-8">
      <div>
        <h1 className="text-heading font-medium tracking-tight">Hola, {user.firstName}</h1>
        <p className="text-sm text-muted-foreground">{user.company.name}</p>
      </div>
      {counter ? <FrontDeskHome user={user} /> : null}
      {bench ? <TechnicianBench technicianName={technicianName} /> : null}
      {!counter && !bench ? (
        <p className="rounded-sm border border-dashed border-border p-6 text-sm text-muted-foreground">
          Usá el menú para ir a tus secciones. Si te falta acceso a algo, pedíselo al dueño.
        </p>
      ) : null}
    </PageContainer>
  );
}
