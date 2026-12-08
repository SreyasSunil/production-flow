import type { MetadataRoute } from "next";

// Lets phones "Add to Home Screen" with the app's name, colours and logo.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ProductionFlow",
    short_name: "ProductionFlow",
    description: "Production team scheduling",
    start_url: "/calendar",
    display: "standalone",
    background_color: "#0a0f1d",
    theme_color: "#0a0f1d",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
