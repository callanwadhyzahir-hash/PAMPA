import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Product photos live in Netlify Blobs, served by our own /media route.
    // The Vercel Blob host only remains for photos uploaded before the move.
    remotePatterns: [
      { protocol: "https", hostname: "pampa-erp.com", pathname: "/media/**" },
      { protocol: "https", hostname: "www.pampa-erp.com", pathname: "/media/**" },
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
