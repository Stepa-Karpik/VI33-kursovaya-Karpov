import {
  useState,
  useEffect,
  useRef,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  Paperclip,
  X,
  Inbox,
  Eye,
  EyeOff,
  RefreshCw,
} from "lucide-react";
import { api, state, type Status } from "./api";

export function useData<T>(url: string | null, revision = 0) {
  const [record, set] = useState<{ key: string; value?: T; error?: string }>();
  const [attempt, retry] = useState(0);
  const key = url + ":" + revision + ":" + attempt;
  useEffect(() => {
    if (!url) return;
    let current = true;
    api<T>(url)
      .then((value) => {
        if (current) set({ key, value });
      })
      .catch((e) => {
        if (current) set({ key, error: e.message });
      });
    return () => {
      current = false;
    };
  }, [url, key]);
  const active = record?.key === key ? record : undefined;
  return {
    data: active?.value,
    refresh: () => retry((i) => i + 1),
    pending:
      !active?.value && url ? (
        active?.error ? (
          <div className="empty">
            <ErrorBox text={active.error} />
            <button className="secondary" onClick={() => retry((i) => i + 1)}>
              Повторить
            </button>
          </div>
        ) : (
          <div className="empty" role="status">
            <RefreshCw className="spin" />
            Загрузка…
          </div>
        )
      ) : null,
  };
}

export function ErrorBox({ text }: { text?: string }) {
  return text ? (
    <div role="alert" className="error">
      <AlertCircle size={18} />
      {text}
    </div>
  ) : null;
}
export function useAction() {
  const [busy, set] = useState(false);
  const [error, show] = useState("");
  const lock = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    set(true);
    show("");
    try {
      await fn();
    } catch (e) {
      show(e instanceof Error ? e.message : "Повторите попытку");
    } finally {
      set(false);
      lock.current = false;
    }
  }
  function submit(fn: (f: HTMLFormElement) => Promise<void>) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      void run(() => fn(form));
    };
  }
  return { busy, run, submit, show, error: <ErrorBox text={error} /> };
}
export function Password({
  label = "Пароль",
  name = "password",
  current = false,
}: {
  label?: string;
  name?: string;
  current?: boolean;
}) {
  const [visible, toggle] = useState(false);
  return (
    <label>
      {label}
      <span className="password">
        <input
          type={visible ? "text" : "password"}
          name={name}
          minLength={current ? 1 : 12}
          maxLength={128}
          placeholder={current ? "Введите пароль" : "Минимум 12 символов"}
          required
          autoComplete={current ? "current-password" : "new-password"}
        />
        <button
          type="button"
          className="icon"
          aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={dialog} onCancel={close} aria-label={title}>
      <div className="row">
        <h2>{title}</h2>
        <button className="icon" aria-label="Закрыть" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ text = "Здесь пока нет записей" }: { text?: string }) {
  return (
    <div className="empty">
      <Inbox size={32} />
      {text}
    </div>
  );
}
export function Badge({ status }: { status: Status }) {
  return <span className={"badge " + status}>{state[status]}</span>;
}
export function Title({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="row pageTitle">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
export function Files({
  files,
  set,
}: {
  files: File[];
  set: (v: File[]) => void;
}) {
  const [error, show] = useState("");
  return (
    <div className="stack compact">
      <label className="upload">
        <Paperclip />
        Прикрепить документы
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          multiple
          onChange={(e) => {
            const all = files.concat(Array.from(e.currentTarget.files || []));
            e.currentTarget.value = "";
            if (
              all.length > 3 ||
              all.some(
                (f) =>
                  f.size > 4194304 ||
                  !f.size ||
                  !/[.](jpe?g|png|pdf)$/i.test(f.name),
              )
            )
              show("Выберите до 3 файлов PDF, JPG или PNG по 4 МБ.");
            else {
              show("");
              set(all);
            }
          }}
        />
      </label>
      <small>До 3 файлов по 4 МБ · PDF, PNG или JPG</small>
      {files.map((file, i) => (
        <div key={i} className="row">
          <span>{file.name}</span>
          <button
            type="button"
            className="icon"
            aria-label="Убрать документ"
            onClick={() => set(files.filter((_, j) => j !== i))}
          >
            <X />
          </button>
        </div>
      ))}
      <ErrorBox text={error} />
    </div>
  );
}
export function Notice({ text, close }: { text: string; close: () => void }) {
  return (
    <div className="toast" role="status">
      <CheckCircle2 />
      {text}
      <button className="icon" onClick={close} aria-label="Закрыть">
        <X />
      </button>
    </div>
  );
}
