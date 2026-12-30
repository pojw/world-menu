export function Failure({
  error,
  retry,
}: {
  error: Error;
  retry: () => unknown;
}) {
  return (
    <div className="text-center p-10" role="alert">
      <p className="mb-4">{error.message}</p>
      <button className="action" onClick={retry}>
        Try again
      </button>
    </div>
  );
}
