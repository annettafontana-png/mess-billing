import type { Metadata, Viewport } from 'next';
import { PwaRegister } from './pwa-register';
import './globals.css';

export const metadata: Metadata = {
  title: 'MessFlow — Mess Billing',
  description: 'Transparent mess attendance, student billing and inventory.',
  manifest: '/manifest.webmanifest',
};
export const viewport: Viewport = {
  themeColor: '#142238',
  width: 'device-width',
  initialScale: 1,
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><PwaRegister />{children}</body></html>;
}
