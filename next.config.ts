import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only this origin may ask for the microphone (Talk), never a page it embeds.
  headers: async () => [
    { source: "/:path*", headers: [{ key: "Permissions-Policy", value: "microphone=(self)" }] },
  ],
};

export default nextConfig;
