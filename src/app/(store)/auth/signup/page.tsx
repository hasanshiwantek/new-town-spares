import React from "react";
import SignupPage from "@/app/components/Auth/Signup";
import { Metadata } from "next";
import ProtectedRoute from "@/app/components/ProtectedPages/ProtectedRoute";
export const metadata: Metadata = {
  title: "Sign Up",
  description:
    "Create your account at New Town Spares to access premium services.",
  keywords: ["signup", "register", "new town spares", "create account"],
  robots: { index: false, follow: false },
};

const page = () => {
  return (
   <ProtectedRoute>
     <div>
      <SignupPage />
    </div>
   </ProtectedRoute>
  );
};

export default page;
