export type Role = "client" | "manager" | "admin";
export type User = {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
};
export type Auth = { user: User; csrf: string };
export type Product = {
  id: number;
  name: string;
  description: string;
  icon: "home" | "car" | "plane" | "shield";
  rate: number;
  risk: number;
  visible: boolean;
  version: number;
};
export type Quote = {
  product_id: number;
  insured: number;
  months: number;
  version: number;
  premium: number;
};
export type Policy = {
  holder: string;
  remaining: number;
  id: number;
  number: string;
  application: number;
  product: string;
  location: string;
  start: string;
  end: string;
  insured: number;
  premium: number;
  months: number;
};
export const kinds = {
  application: "Страхование",
  claim: "Страховой случай",
  complaint: "Жалоба",
  appeal: "Апелляция",
};
export const state = {
  new: "Новое",
  review: "На рассмотрении",
  waiting: "Нужны документы",
  approved: "Одобрено",
  rejected: "Отказано",
  resolved: "Удовлетворено",
};
export const roles = {
  client: "Клиент",
  manager: "Менеджер",
  admin: "Администратор",
};
export type Kind = keyof typeof kinds;
export type Status = keyof typeof state;
export type Ticket = {
  id: number;
  number: string;
  kind: Kind;
  created: string;
  status: Status;
  version: number;
  assigned: boolean;
};
export type Detail = Ticket & {
  client: string;
  email: string;
  location?: string;
  message?: string;
  reference?: string;
  policy?: string;
  occurred?: string;
  product?: string;
  months?: number;
  premium?: string;
  insured?: number;
  payout?: number;
  contract?: Policy;
  files: { id: number; name: string; size: number }[];
  events: {
    created: string;
    status: Status;
    role: Role;
    message: string;
    deadline?: string;
  }[];
  original?: {
    message?: string;
    location?: string;
    product?: string;
    decision: string;
  };
};
export const money = (value: number | string) =>
  Number(value).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " ₽";
export const date = (s: string) =>
  s.slice(0, 10).split("-").reverse().join(".");
export function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

let csrf = "";
export function setToken(value: string) {
  csrf = value;
}
export async function api<T>(
  url: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const response = await fetch("/api" + url, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error("Сервер недоступен. Проверьте соединение.");
  });
  if (response.status === 401 && url !== "/login" && url !== "/me")
    window.dispatchEvent(new Event("expired"));
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.detail || "Ошибка сервера. Обновите страницу.");
  return result as T;
}
export const fields = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<string, string>;
export async function encodeFiles(files: File[]) {
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      data: await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.readAsDataURL(file);
      }),
    })),
  );
}
