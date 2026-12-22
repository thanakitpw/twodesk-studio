import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    // รูปเป็น WebP ขนาดพอดีอยู่แล้ว — ส่งตรงจาก edge cache (worker.ts) ไม่ต้องย่อสดทีละขนาด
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
