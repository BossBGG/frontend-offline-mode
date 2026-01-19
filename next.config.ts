import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;

// const withPWA = require('@ducanh2912/next-pwa').default({
//   dest: 'public',
//   disable: process.env.NODE_ENV === 'development',
//   register: true,
//   skipWaiting: true,
//   sw: 'sw.js',
//   fallbacks: {
//     document: '/offline',
//   },
// });

// module.exports = withPWA({
//   reactStrictMode: true,
// });