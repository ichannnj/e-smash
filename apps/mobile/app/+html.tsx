import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en" className="dark" style={{ backgroundColor: "#080E12" }}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, shrink-to-fit=no"
        />
        <meta name="theme-color" content="#080E12" />
        <ScrollViewStyleReset />
      </head>
      <body style={{ backgroundColor: "#080E12" }}>{children}</body>
    </html>
  );
}
