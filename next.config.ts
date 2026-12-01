import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  // Allow your phone's IP address to access the dev server
  allowedDevOrigins: ['192.168.8.101'], 
};

export default nextConfig;