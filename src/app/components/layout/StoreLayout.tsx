import React from "react";
import Footer from "./Footer";
import Header from "./Header";
import PageTransition from "./PageTransition";

interface StoreLayoutProps {
  children: React.ReactNode;
  topBanner?: React.ReactNode;
  bottomBanner?: React.ReactNode;
}

// Store pages: header, footer and the dashboard's banners
const StoreLayout = ({
  children,
  topBanner,
  bottomBanner,
}: StoreLayoutProps) => (
  <>
    {topBanner}
    <Header />
    <PageTransition>{children}</PageTransition>
    {bottomBanner}
    <Footer />
  </>
);

export default StoreLayout;
