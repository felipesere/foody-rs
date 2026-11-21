/** The one "waiting for data" message, announced politely to screen readers. */
export function Loading(props: { what?: string }) {
  return (
    <p role="status" className="text-muted">
      Loading{props.what ? ` ${props.what}` : ""}…
    </p>
  );
}
