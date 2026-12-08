export const metadata = {
  title: {
    default: 'Climbing Catalog',
    template: '%s — Climbing Catalog',
  },
  description: 'Explore climbing areas and crags from around the world',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{
        margin: 0,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
        background: '#0f1117',
        color: '#e8eaed',
        minHeight: '100vh',
      }}>
        {children}
      </body>
    </html>
  );
}