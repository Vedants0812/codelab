export const metadata = {
  title: 'CodeLab',
  description: 'Learn to code the way real companies work',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}