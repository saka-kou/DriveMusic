import type { Metadata } from "next";
import "./globals.css";
import PlaybackProvider from "./components/PlaybackProvider";

export const metadata: Metadata = {
  title: "DriveMusic",
  description: "音楽と一緒に楽しむドライブアプリ",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>
        <PlaybackProvider>{children}</PlaybackProvider>
      </body>
    </html>
  );
}
