import type { Metadata } from 'next';
import { Lab } from '@/components/Lab';

export const metadata: Metadata = { title: 'Lab', description: 'Paste Python, numpy and pandas included. Watch it run, find what breaks it, and compare it with another version.' };
export default function Page() { return <Lab />; }
