"use client";

import { useEffect, useRef } from "react";
import { requestStaffSession } from "../lib/staff-session-request";
import { useMutation } from "@tanstack/react-query";

export function useStaffSession(
  method: "POST" | "DELETE",
  onSuccess: () => void,
) {
  const active = useRef<AbortController | null>(null);
  // Never put a Google credential in mutation variables or cached results.
  const credential = useRef<string | undefined>(undefined);
  useEffect(
    () => () => {
      active.current?.abort();
      credential.current = undefined;
    },
    [],
  );

  const mutation = useMutation({
    mutationKey: ["staff-session", method],
    retry: false,
    gcTime: 0,
    networkMode: "always",
    mutationFn: async () => {
      const controller = active.current;
      if (!controller) throw new Error("Session request cancelled.");
      const token = credential.current;
      credential.current = undefined;
      await requestStaffSession(method, controller.signal, token);
    },
    onSuccess: () => {
      if (!active.current?.signal.aborted) onSuccess();
    },
    onSettled: () => {
      active.current = null;
    },
  });

  function submit(token?: string) {
    if (active.current) return;
    active.current = new AbortController();
    credential.current = token;
    mutation.mutate();
  }
  return {
    submit,
    pending: mutation.isPending || mutation.isSuccess,
    error: mutation.error?.message,
  };
}
