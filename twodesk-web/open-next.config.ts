import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";

// หน้าที่ดึงข้อมูลเป็น force-dynamic ทั้งหมดและไม่มี revalidate จึงต้องใช้แค่ R2
// เก็บหน้าที่ prerender ไว้ (ไม่ต้องมี D1 tag cache หรือ DO queue)
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
});
