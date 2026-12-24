"use client";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RootState } from "@/redux/store";

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const router = useRouter();
  // Only visitors who arrive signed in go home. The sign-in and sign-up forms
  // send the customer on themselves, after moving the guest cart.
  const [arrivedSignedIn] = useState(isAuthenticated);

  useEffect(() => {
    if (arrivedSignedIn) router.push("/");
  }, [arrivedSignedIn, router]);
     
  if (isAuthenticated === undefined || isAuthenticated === null || isAuthenticated) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="loader border-7 border-brand-orange border-t-transparent rounded-full w-32 h-32 animate-spin"></div>
      </div>
    );
  }
  return <>{children}</>; // ✅ must return children inside a fragment or div
}