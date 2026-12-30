import React from 'react'
import type { Metadata } from 'next'
import Privacy from '@/app/components/Privacy/Privacy'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How New Town Spares collects, uses and protects your personal information.',
  alternates: { canonical: '/privacyPolicy' },
}

const page = () => {
  return (
    <div>
      <Privacy/>
    </div>
  )
}

export default page