type WorkerRequest =
  | { id: number; action?: 'stringify'; payload: unknown }
  | { id: number; action: 'parse'; text: string };

type WorkerResponse =
  | { id: number; ok: true; json: string }
  | { id: number; ok: true; payload: unknown }
  | { id: number; ok: false; error: string };

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

workerScope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  const id = request?.id ?? 0;
  try {
    if (request?.action === 'parse') {
      const payload = JSON.parse(request.text);
      workerScope.postMessage({ id, ok: true, payload });
      return;
    }

    const json = JSON.stringify(request?.payload, null, 2);
    if (typeof json !== 'string' || json.length === 0) {
      throw new Error('Không tạo được nội dung JSON.');
    }
    workerScope.postMessage({ id, ok: true, json });
  } catch (error) {
    workerScope.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : 'Không thể xử lý dữ liệu JSON.',
    });
  }
};
