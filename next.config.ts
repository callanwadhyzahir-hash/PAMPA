import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Product photos live in Netlify Blobs, served by our own /media route.
    remotePatterns: [
      { protocol: "https", hostname: "pampa-erp.com", pathname: "/media/**" },
      { protocol: "https", hostname: "www.pampa-erp.com", pathname: "/media/**" },
    ],
  },
};

export default nextConfig;
