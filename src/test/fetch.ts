type FetchResponseInit = {
  ok: boolean;
  status?: number;
  text?: () => Promise<string>;
  blob?: () => Promise<Blob>;
};

export function makeFetchResponse(init: FetchResponseInit): Response {
  return {
    ok: init.ok,
    status: init.status ?? (init.ok ? 200 : 500),
    text: init.text ?? (async () => ''),
    blob: init.blob ?? (async () => new Blob()),
  } as Response;
}
