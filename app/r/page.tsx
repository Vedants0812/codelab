import type { Metadata } from 'next';
import { Result } from '@/components/Result';

export const metadata: Metadata = { title: 'Result', robots: { index: false } };
export default function Page() { return <Result />; }
