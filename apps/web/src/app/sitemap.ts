import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

const ROUTES = ["", "/product", "/how-it-works", "/use-cases", "/developers", "/security", "/network", "/verify", "/faq", "/about", "/desk", "/pay"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((r) => ({ url: `${SITE_URL}${r}` }));
}
