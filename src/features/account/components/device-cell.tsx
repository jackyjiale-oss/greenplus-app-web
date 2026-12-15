/** A device's name with its user agent underneath, cut short; the full value is the `title`. */
export function DeviceCell({ name, userAgent }: { name: string; userAgent: string | null }) {
  return (
    <div className="grid gap-0.5">
      <span className="font-medium">{name}</span>
      {userAgent ? (
        <span className="block max-w-xs truncate text-xs text-muted-foreground" title={userAgent}>
          {userAgent}
        </span>
      ) : null}
    </div>
  );
}
