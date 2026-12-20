import {
  useIsFetching,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@orbs/ui/controls/button";

export function QueryRefreshButton({
  scope,
  label,
  showText = false,
}: {
  scope: QueryKey;
  label: string;
  showText?: boolean;
}) {
  const client = useQueryClient();
  const busy = useIsFetching({ queryKey: scope, type: "active" }) > 0;
  return (
    <Button
      type="button"
      variant="ghost"
      size={showText ? "sm" : "icon"}
      className={
        showText ? "min-h-11 rounded-xl text-sm" : "size-11 rounded-lg"
      }
      title={label}
      aria-label={label}
      aria-busy={busy}
      disabled={busy}
      onClick={() =>
        void client.refetchQueries(
          { queryKey: scope, type: "active" },
          { cancelRefetch: false },
        )
      }
    >
      <RefreshCw size={16} aria-hidden="true" />
      {showText && "Refresh"}
    </Button>
  );
}
