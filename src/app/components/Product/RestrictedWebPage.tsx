"use client";

import { useAppSelector } from "@/hooks/useReduxHooks";
import { fetchWebPage, type WebPageResult } from "@/lib/api/products";
import { RootState } from "@/redux/store";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import DynamicWebPage from "./DynamicWebPage";

interface RestrictedWebPageProps {
  pathname: string;
  pageName?: string;
}

// A "Restrict to customers only" page. The server can't load it: the
// customer's token is only in the browser.
const RestrictedWebPage = ({ pathname, pageName }: RestrictedWebPageProps) => {
  const token = useAppSelector((state: RootState) => state.auth?.token);
  // undefined: not answered yet
  const [result, setResult] = useState<WebPageResult | null | undefined>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setResult(undefined);
    setFailed(false);
    if (!token) return;

    let cancelled = false;
    fetchWebPage(pathname, String(token).replace(/^Bearer\s+/i, ""))
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, token]);

  if (token && result === null) notFound();
  if (token && result && !result.requiresLogin)
    return <DynamicWebPage webPages={result.page} />;

  // No token, or one the backend no longer accepts
  const needsSignIn = !token || !!result?.requiresLogin;

  return (
    <main className="w-full max-w-[900px] mx-auto pt-10">
      <h1 className="!text-[28px] mb-4 text-text-secondary mt-5">{pageName}</h1>
      <div aria-live="polite" className="text-[14px] text-text-secondary">
        {needsSignIn ? (
          <>
            <p>Please sign in to view this page.</p>
            <Link
              href={`/auth/login?redirect=${encodeURIComponent(pathname)}`}
              className="inline-block mt-6 px-8 py-3 bg-brand-orange hover:bg-brand-brown text-white text-[14px] transition-colors"
            >
              Sign In
            </Link>
          </>
        ) : (
          <p>
            {failed
              ? "Failed to load this page. Please try again later."
              : "Loading..."}
          </p>
        )}
      </div>
    </main>
  );
};

export default RestrictedWebPage;
