import StoreLogo from "@/app/components/Header/StoreLogo";
import { Toaster } from "@/components/ui/sonner";

// /checkout and everything under it: only the logo, no store header, footer
// or banners. The currency can't be changed from here.
export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="border-b border-card-border lg:px-6">
        <div className="w-full max-w-[1170px] mx-auto px-4 sm:px-6 py-5 lg:py-10">
          <div className="w-fit">
            <StoreLogo />
          </div>
        </div>
      </header>
      {/* The checkout pages drop their own side padding from lg up */}
      <main className="grow w-full pt-3 pb-10 lg:px-6">{children}</main>
      <Toaster position="top-center" />
    </>
  );
}
