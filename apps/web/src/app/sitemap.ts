import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

const ROUTES = ["", "/try", "/product", "/how-it-works", "/use-cases", "/compare", "/developers", "/integrate", "/security", "/network", "/verify", "/challenge", "/check", "/statement", "/judge", "/faq", "/about", "/changelog", "/desk", "/pay"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((r) => ({ url: `${SITE_URL}${r}` }));
}
