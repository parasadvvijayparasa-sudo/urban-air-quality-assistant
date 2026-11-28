import './globals.css';

export const metadata = {
  title: 'Urban Air Quality Assistant | Family Smog & AQI Action Plan',
  description:
    'GenAI-powered daily air quality protection, low-emission routines, and indoor air hacks for families.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-emerald-800 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-amber-300"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
