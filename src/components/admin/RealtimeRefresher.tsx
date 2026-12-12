"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

interface RealtimeRefresherProps {
  intervalMs?: number;
}

export const RealtimeRefresher = ({ intervalMs = 5000 }: RealtimeRefresherProps) => {
  const router = useRouter();

  useEffect(() => {
    const refreshIfVisible = () => {
      // Don't hammer the database for admins who left the tab in the background.
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };

    const intervalId = setInterval(refreshIfVisible, intervalMs);

    return () => clearInterval(intervalId);
  }, [router, intervalMs]);

  return null;
};
