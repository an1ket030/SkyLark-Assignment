import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'Skylark Drones — Business Intelligence Agent',
  description:
    'Conversational AI agent for founders to query live pipeline, revenue, and operational data from Monday.com boards.',
  keywords: ['Skylark Drones', 'Business Intelligence', 'Pipeline', 'Work Orders', 'Monday.com'],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased bg-slate-950 text-slate-100 min-h-screen">
        {children}
      </body>
    </html>
  );
}
