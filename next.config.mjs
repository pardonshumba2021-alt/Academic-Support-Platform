/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  experimental: { cpus: 2, serverActions: { bodySizeLimit: '10mb' } },
};
export default nextConfig;
