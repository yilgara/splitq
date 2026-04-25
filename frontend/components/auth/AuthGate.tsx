"use client";
import { useEffect, useState, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { fetchMe, getToken, clearAuth } from "../../lib/auth";

export default function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/signin");
      return;
    }
    fetchMe().then((user) => {
      if (!user) {
        clearAuth();
        router.replace("/signin");
      } else {
        setReady(true);
      }
    });
  }, [router]);

  if (!ready) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#000",
          color: "rgba(255,255,255,0.4)",
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
        }}
      >
        Loading…
      </div>
    );
  }
  return <>{children}</>;
}
