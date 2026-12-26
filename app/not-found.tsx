import Link from 'next/link';

export default function NotFound() {
  return <main className="result" id="main"><h1>There’s no page here</h1><p className="lede">The address may have changed when CodeLab was rebuilt.</p><p><Link className="btn btn-main" href="/lab">Open the lab</Link></p></main>;
}
