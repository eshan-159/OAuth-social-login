import './globals.css';

export const metadata = {
  title: 'Auth2',
  description: 'OAuth login'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
