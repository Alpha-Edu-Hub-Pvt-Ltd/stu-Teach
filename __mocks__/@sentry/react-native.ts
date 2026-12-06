export const init = jest.fn();
export const captureException = jest.fn();
export const withScope = jest.fn((cb: (scope: Record<string, unknown>) => void) =>
  cb({
    setTag: jest.fn(),
    setUser: jest.fn(),
    setLevel: jest.fn(),
    setExtra: jest.fn(),
  })
);
export const wrap = jest.fn(<T,>(component: T): T => component);
