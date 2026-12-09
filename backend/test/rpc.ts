interface WithRpcError {
  getError(): unknown;
}

function isRpcError(err: unknown): err is WithRpcError {
  return typeof (err as WithRpcError | null)?.getError === 'function';
}

export async function errorCodeOf(work: Promise<unknown>): Promise<string | undefined> {
  try {
    await work;
  } catch (err) {
    if (isRpcError(err)) return (err.getError() as { code: string }).code;
    throw err;
  }
  return undefined;
}
