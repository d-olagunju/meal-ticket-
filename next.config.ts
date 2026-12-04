import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  // This tells Next.js not to bundle pdfkit, which fixes the font issue
  serverExternalPackages: ['pdfkit'], 
};

export default nextConfig;