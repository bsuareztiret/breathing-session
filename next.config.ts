import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/breathing-session",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
