import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Product photos live in Netlify Blobs, served by our own /media route.
    remotePatterns: [
      { protocol: "https", hostname: "pampa-erp.com", pathname: "/media/**" },
      { protocol: "https", hostname: "www.pampa-erp.com", pathname: "/media/**" },
    ],
  },
  // Repairs moved out of the Apple section: it now serves Apple and Android shops.
  async redirects() {
    return [
      { source: "/dashboard/apple/repairs", destination: "/dashboard/repairs", permanent: true },
      { source: "/dashboard/apple/repairs/:path*", destination: "/dashboard/repairs/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
