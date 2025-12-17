import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ToxScan AI',
  description: 'Локальный помощник по токсикологии и нормативам',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
