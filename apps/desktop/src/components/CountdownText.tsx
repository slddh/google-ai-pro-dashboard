import { useEffect, useState } from "react";
import { formatCountdown } from "../utils/format";

interface CountdownTextProps {
  resetAt: string | null;
  className?: string;
}

export function CountdownText({ resetAt, className = "" }: CountdownTextProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!resetAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [resetAt]);

  const text = formatCountdown(resetAt, nowMs);
  if (!text) return null;
  return <span className={className}>{text}</span>;
}
