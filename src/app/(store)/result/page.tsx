import React from 'react'
import { Metadata } from "next";
import ResultSuccess from '@/app/components/Result/ResultSuccess';

export const metadata: Metadata = {
  title: "Newsletter Subscription",
  description: "Your New Town Spares newsletter subscription.",
  robots: { index: false, follow: false },
};

const page = () => {
  return (
    <main>
      <ResultSuccess />
    </main>
  )
}

export default page