import StoreLayout from "@/app/components/layout/StoreLayout";

export default function Layout({
  children,
  topBanner,
  bottomBanner,
}: {
  children: React.ReactNode;
  topBanner: React.ReactNode;
  bottomBanner: React.ReactNode;
}) {
  return (
    <StoreLayout topBanner={topBanner} bottomBanner={bottomBanner}>
      {children}
    </StoreLayout>
  );
}
