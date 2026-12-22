import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    // ส่งไฟล์ WebP จาก R2 ตรงๆ — การย่อรูปสดบน Cloudflare ทำให้เปิดครั้งแรกช้า 6–11 วินาที
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "workers.paper.design",
      },
      {
        protocol: "https",
        hostname: "v3b.fal.media",
      },
    ],
  },
};

// ให้ `next dev` ใช้ D1 / R2 จำลองในเครื่อง (.wrangler/state)
initOpenNextCloudflareForDev();

export default withNextIntl(nextConfig);
