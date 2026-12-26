import Link from 'next/link';

export const REPO = 'https://github.com/Vedants0812/codelab';
export const REPORT = `${REPO}/issues/new?template=wrong-answer.yml`;

export const Mark = () => (
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
    <defs><radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff" /><stop offset=".45" stopColor="#b9c2cf" /><stop offset="1" stopColor="#3a414c" /></radialGradient></defs>
    <path d="M23.2 23.2A10.2 10.2 0 1 1 20.6 6.9" fill="none" stroke="#ffb454" strokeWidth="3.4" strokeLinecap="round" />
    <circle cx="24.4" cy="10.2" r="4.6" fill="url(#ball)" />
  </svg>
);

export const Header = () => (
  <header className="top">
    <a className="skip" href="#main">Skip to content</a>
    <Link href="/" className="brand"><Mark />CodeLab</Link>
    <nav aria-label="Main">
      <Link href="/#tools" className="wide-only">What it does</Link>
      <Link href="/#examples" className="wide-only">Examples</Link>
      <a href={REPO}>Source</a>
      <Link href="/lab" className="btn btn-main btn-small">Open the lab</Link>
    </nav>
  </header>
);
