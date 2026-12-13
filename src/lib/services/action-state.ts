export type ActionState<T = undefined> =
  | { status: "idle" }
  | { status: "success"; message: string; data?: T }
  | { status: "error"; message: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

export const IDLE: ActionState = { status: "idle" };
