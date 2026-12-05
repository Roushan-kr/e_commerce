import { LoginForm } from '@/components/login-form';
import { getServerSession } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  const session = await getServerSession();
  if (session?.user.platformRole === 'PLATFORM_OWNER') {
    redirect('/admin');
  }

  return (
    <LoginForm
      title="Platform Owner Login"
      subtitle="Sign in to manage merchants and platform settings."
      scope="admin"
      redirectTo="/admin"
    />
  );
}
