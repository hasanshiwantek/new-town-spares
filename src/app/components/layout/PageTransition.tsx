// // file: components/layout/PageTransition.tsx
// "use client";

// import React from "react";
// import { usePathname } from "next/navigation";
// import { AnimatePresence, motion } from "framer-motion";

// export default function PageTransition({
//   children,
// }: {
//   children: React.ReactNode;
// }) {
//   const pathname = usePathname();

//   return (
//     <AnimatePresence mode="wait" initial={false}>
//       <motion.main
//         key={pathname}
//         className={`flex-grow ${
//           pathname.includes("/auth")
//             ? ""
//             : "py-2 lg:px-[7%] xl:px-[7%] 2xl:px-[6%] md:px-[7%] px-[7%]"
//         }`}
//         initial={{ opacity: 0, y: 15 }}
//         animate={{ opacity: 1, y: 0 }}
//         exit={{}} // You can customize exit transition if needed
//         transition={{ duration: 0.4, ease: "easeOut" }}
//       >
//         {children}
//       </motion.main>
//     </AnimatePresence>
//   );
// }

// file: components/layout/PageTransition.tsx
"use client";

import { Toaster } from "@/components/ui/sonner";
import { motion } from "framer-motion";
import { usePathname } from "next/navigation";
import React, { useEffect, useRef } from "react";
import { MAIN_CONTENT_ID } from "./SkipLink";

export default function PageTransition({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // The first page shows at once; only later navigations fade in
  const hasLoaded = useRef(false);
  useEffect(() => {
    hasLoaded.current = true;
  }, []);

  return (
    // No AnimatePresence: it mounted each new page twice (first inside the old
    // wrapper, then in the new one), so every request on the page ran twice
    <motion.div
      key={pathname}
      id={MAIN_CONTENT_ID}
      tabIndex={-1} // so the skip link can move focus here
      className={`grow outline-none ${
        pathname === "/" ||
        [
          "/auth",
          "/category",
          "/brand",
          "/privacyPolicy",
          "/payment-options",
          "/terms-conditions",
          "/shipping-policy",
          "/returnPolicy",
          "/contact-us",
          "/about-us",
        ].some((p) => pathname.includes(p))
          ? "w-full max-w-[1684px] mx-auto px-7 xl:px-28 pt-[12px] pb-[42px]"
          : pathname.includes("/my-account") || pathname.includes("/blogs")
            ? "pt-[12px] pb-[42px] px-[21px] min-[801px]:px-[84px]"
            : "pt-[12px] pb-[42px] px-[5%] min-[801px]:px-[84px]"
      }`}
      initial={hasLoaded.current ? { opacity: 0, y: 15 } : false}
      animate={{ opacity: 1, y: 0 }}
      // exit={{}} // You can customize exit transition if needed
      transition={{ duration: 0.4, ease: "easeOut" }}
    >
      {children}
      <Toaster position="top-center" />
    </motion.div>
  );
}
