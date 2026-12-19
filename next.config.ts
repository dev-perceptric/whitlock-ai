import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep these as plain Node packages on the server instead of bundling them.
  serverExternalPackages: ["pg", "unpdf", "mammoth", "bcryptjs"],
  poweredByHeader: false,
  // Small self-contained server for the Docker image (see Dockerfile).
  output: "standalone",
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
