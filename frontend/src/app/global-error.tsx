"use client";

import ErrorScreen from "./error";
import "./globals.css";

/** Replaces the root layout when the layout itself throws, so it renders its own document. */
export default function GlobalError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something broke</title>
        <ErrorScreen {...props} />
      </body>
    </html>
  );
}
