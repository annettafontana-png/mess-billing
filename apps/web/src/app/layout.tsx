import type { Metadata, Viewport } from 'next';
import SiteChrome from '@/components/SiteChrome';
import { PwaRegister } from './pwa-register';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Panjab University · Hostel Mess Management', template: '%s · PU Hostel Mess' },
  description: 'Transparent meal attendance, itemised monthly bills and payments for Panjab University hostel messes.',
  manifest: '/manifest.webmanifest',
  applicationName: 'PU Hostel Mess',
};
export const viewport: Viewport = {
  themeColor: '#7A1C1C',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <PwaRegister />
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
