"use client";
import { Button } from "@orbs/ui/controls/button";

import { useEffect, useState } from "react";

export function HistoryWait() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return slow ? (
    <p role="status" className="my-3 text-sm">
      Still loading order history. Larger periods can take longer.{" "}
      <Button
        variant="link"
        size="content"
        type="button"
        className="text-sm text-link underline focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => window.location.reload()}
      >
        Reload this view
      </Button>
    </p>
  ) : null;
}
