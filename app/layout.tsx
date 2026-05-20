export const metadata = {
  title: 'CodeLab',
  description: 'Learn to code the way real companies work',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
