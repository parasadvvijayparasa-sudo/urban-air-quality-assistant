import './globals.css';

export const metadata = {
  title: 'Urban Air Quality Assistant | Family Smog & AQI Action Plan',
  description:
    'GenAI-powered daily air quality protection, low-emission routines, and indoor air hacks for families.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
