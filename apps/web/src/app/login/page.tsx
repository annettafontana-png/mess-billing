import type { Metadata } from 'next';
import AuthScreen from '@/components/AuthScreen';
import { PageHead } from '@/components/ui';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <main className="container page">
      <div className="page-narrow">
        <PageHead eyebrow="Panjab University hostels" title="Mess account" lede="Students, mess contractors and wardens sign in here." />
        <AuthScreen initialMode="login" />
      </div>
    </main>
  );
}
