import DynamicFavicon from "@/components/DynamicFavicon";
import ScriptInjector from "@/components/ScriptInjector";
import React from "react";
import Providers from "../Providers";
import SiteStartup from "./SiteStartup";

// Shared by every page. What's around the page (header, footer…) belongs to
// the route group: (store)/layout.tsx or (checkout)/layout.tsx.
const LayoutWrapper = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="flex flex-col min-h-screen">
      <Providers>
        {/* First, so the visitor session exists before any other request */}
        <SiteStartup />
        <ScriptInjector />
        <DynamicFavicon />
        {children}
      </Providers>
    </div>
  );
};

export default LayoutWrapper;
