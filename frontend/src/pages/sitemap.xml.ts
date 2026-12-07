import type { APIRoute } from "astro";
import { blogs } from "../data/blogs";

export const prerender = true;

const DEFAULT_SITE = "https://gauravdoliya.in";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toIsoDate(dateStr: string): string | undefined {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().split("T")[0];
}

export const GET: APIRoute = ({ site }) => {
  const baseUrl = (site?.toString() || DEFAULT_SITE).replace(/\/$/, "");

  const staticRoutes = [
    { path: "/", changefreq: "weekly", priority: "1.0" },
    { path: "/blogs/", changefreq: "weekly", priority: "0.8" },
    { path: "/contact/", changefreq: "monthly", priority: "0.7" },
  ];

  const blogRoutes = blogs.map((post) => ({
    path: `/blog/${post.slug}/`,
    lastmod: toIsoDate(post.date),
    changefreq: "monthly",
    priority: "0.7",
  }));

  const urls = [...staticRoutes, ...blogRoutes]
    .map((entry) => {
      const loc = escapeXml(`${baseUrl}${entry.path}`);
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : "";
      return `  <url>\n    <loc>${loc}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
