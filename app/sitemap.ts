import type { MetadataRoute } from "next";

const baseUrl = "https://fel-sekka-production.up.railway.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${baseUrl}/`,
    },
    {
      url: `${baseUrl}/login`,
    },
    {
      url: `${baseUrl}/courier/login`,
    },
    {
      url: `${baseUrl}/admin/login`,
    },
  ];
}
