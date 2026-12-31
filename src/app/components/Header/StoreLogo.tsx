"use client";
import navlogo from "@/assets/navlogoreal.webp";
import { useAppSelector } from "@/hooks/useReduxHooks";
import Image from "next/image";
import Link from "next/link";

// The dashboard's logo, linked to the home page (loaded by SiteStartup)
const StoreLogo = ({ onClick }: { onClick?: () => void }) => {
  const { logoUrl, logoType } = useAppSelector((state: any) => state?.home);

  return (
    <Link href="/" onClick={onClick} aria-label="New Town Spares home">
      <div className="relative w-[250px] h-[70px]">
        {logoType == "upload" && (
          <Image
            src={logoUrl || navlogo}
            alt="Logo"
            fill
            fetchPriority="high"
            className="object-contain"
            priority
            sizes="(max-width: 768px) 200px, (max-width: 1200px) 200px, 253px"
          />
        )}
      </div>
    </Link>
  );
};

export default StoreLogo;
