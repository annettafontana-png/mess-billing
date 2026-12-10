import type { Metadata } from 'next';
import AuthScreen from '@/components/AuthScreen';
import { PageHead } from '@/components/ui';

export const metadata: Metadata = { title: 'Create account' };

export default function SignupPage() {
  return (
    <main className="container page">
      <div className="page-narrow">
        <PageHead eyebrow="Panjab University hostels" title="Mess account" lede="Mess contractors can create a workspace for their hostel mess here." />
        <AuthScreen initialMode="signup" />
      </div>
    </main>
  );
}
