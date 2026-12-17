import { Text } from "@chakra-ui/react";

type OrderEvent = { kind: string; createdAt: string };

export function OrderTime({ status, events, now }: {
  status: string;
  events?: OrderEvent[];
  now: number;
}) {
  const match = /^(LAB|IMAGING)_(PENDING|VERIFY|REVIEW)$/.exec(status);
  if (!match || !events) return null;
  const kind = match[1] + "_ORDER";
  const start = events.reduce((latest, event) => {
    if (event.kind !== kind) return latest;
    const timestamp = Date.parse(event.createdAt);
    return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
  }, -Infinity);
  if (!Number.isFinite(start) || start > now) return null;
  const minutes = Math.floor((now - start) / 60000);
  return (
    <Text mt={2}>
      {match[1] === "LAB" ? "Lab" : "Imaging"} order ·{" "}
      {minutes >= 60 && Math.floor(minutes / 60) + " h "}
      {minutes % 60} min since request
    </Text>
  );
}
