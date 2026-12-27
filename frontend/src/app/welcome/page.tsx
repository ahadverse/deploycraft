import type { Metadata } from 'next';
import { LandingPage } from '@/features/landing';

export const metadata: Metadata = {
  title: 'DeployCraft: push to GitHub, your site is live',
  description:
    'A self-hosted platform that deploys static sites from GitHub and tracks releases and incidents.',
};

export default function Page() {
  return <LandingPage />;
}
