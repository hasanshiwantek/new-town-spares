// /app/api/robots/route.ts

import serverAxios from "@/lib/serverAxios";
import { ENV_CONFIG } from "@/config/envConfig";
import { HttpStatusEnum } from "@/const/httpStatus";

export async function GET() {
  // Test/staging sites must not be indexed (duplicate content with the live
  // store), whatever robots.txt the store settings hold
  if (ENV_CONFIG.disallowIndexing) {
    return new Response("User-agent: *\nDisallow: /\n", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  try {
    const res = await serverAxios.get("web/store-setting/get-store-setting");
    // Extract robotsTxt from the response
    const robotsTxt = res.data?.data?.[0]?.website?.robotsTxt;

    if (robotsTxt) {
      const sitemapUrl = `${ENV_CONFIG.siteURL}/sitemap.xml`;
      const robotsWithSitemap = `${robotsTxt}`;

      return new Response(robotsWithSitemap, {
        status: HttpStatusEnum.OK,
        headers: {
          "Content-Type": "text/plain",
          "Cache-Control": "public, max-age=100",
        },
      });
    } else {
      // Fallback if robotsTxt not found in response
      const fallback = `User-agent: *\nAllow: /\nSitemap: ${ENV_CONFIG.siteURL}/sitemap.xml\n`;

      return new Response(fallback, {
        status: HttpStatusEnum.OK,
        headers: { "Content-Type": "text/plain" },
      });
    }

  } catch (err: any) {


    // Fallback on error
    const fallback = `User-agent: *\nAllow: /\nSitemap: ${ENV_CONFIG.siteURL}/sitemap.xml\n`;

    return new Response(fallback, {
      status: HttpStatusEnum.OK,
      headers: { "Content-Type": "text/plain" },
    });
  }
}

