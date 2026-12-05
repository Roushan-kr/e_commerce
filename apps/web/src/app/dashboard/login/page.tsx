import { LoginForm } from '@/components/login-form';
import { getServerSession } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function MerchantLoginPage() {
  const session = await getServerSession();
  if (session?.merchantMembership) {
    redirect('/dashboard');
  }

  return (
    <LoginForm
      title="Merchant Dashboard Login"
      subtitle="Sign in to manage your store and products."
      scope="merchant"
      redirectTo="/dashboard"
    />
  );
}
