import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'MessFlow', description: 'Transparent mess attendance and billing', manifest: '/manifest.webmanifest' };
export const viewport: Viewport = { themeColor: '#142238', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
