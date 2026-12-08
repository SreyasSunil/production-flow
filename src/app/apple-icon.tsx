import { ImageResponse } from "next/og";

// Home-screen icon for phones (iOS needs a PNG). Same logo as the sidebar and favicon.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #6366f1, #7c3aed)",
        }}
      >
        <svg width="112" height="112" viewBox="0 0 24 24" fill="none">
          <path d="M4 7h9M4 12h13M4 17h7" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="18.5" cy="7" r="1.7" fill="#ffffff" />
          <circle cx="20.5" cy="17" r="1.7" fill="#ffffff" />
        </svg>
      </div>
    ),
    size,
  );
}
