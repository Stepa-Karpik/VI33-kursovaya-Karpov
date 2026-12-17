import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { api, fields, roles, type Product, type User } from "./api";
import { Password, Empty, Title, useAction, useData } from "./ui";

type Refresh = { notify: (v: string) => void };
export function Users({ me, notify }: { me: User } & Refresh) {
  const { data, refresh, pending } = useData<User[]>("/users");
  const [id, select] = useState<number>();
  const [q, search] = useState("");
  const user = data?.find((u) => u.id === id);
  const action = useAction();
  const list = data?.filter((u) =>
    [u.name, u.email, roles[u.role]]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <Title title="Пользователи">
        <button
          className="primary"
          onClick={() => {
            select(undefined);
            action.show("");
          }}
        >
          <Plus />
          Новый пользователь
        </button>
      </Title>
      <div className="split">
        <div className="card stack list">
          <h2>Учётные записи</h2>
          <label className="search">
            <Search />
            <input
              aria-label="Поиск пользователя"
              type="search"
              placeholder="Имя, почта или роль"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {pending ||
            (!list?.length ? (
              <Empty />
            ) : (
              list.map((u) => (
                <button
                  className="item"
                  key={u.id}
                  aria-pressed={u.id === id}
                  onClick={() => {
                    select(u.id);
                    action.show("");
                  }}
                >
                  <div>
                    <b>{u.name}</b>
                    <small>
                      № {u.id} · {roles[u.role]}
                    </small>
                    <small>{u.email}</small>
                  </div>
                  <span
                    className={"dot " + (u.active ? "on" : "")}
                    title={u.active ? "Активен" : "Заблокирован"}
                  />
                </button>
              ))
            ))}
        </div>
        {data && (
          <form
            key={id ?? 0}
            className="card stack detail"
            onSubmit={action.submit(async (f) => {
              const values = fields(f);
              if (user) {
                await api(
                  "/users/" + user.id,
                  { role: values.role, active: values.active === "true" },
                  "PUT",
                );
                notify("Права обновлены. Старые сеансы закрыты.");
              } else {
                const item = await api<User>("/users", values);
                select(item.id);
                notify("Учётная запись создана");
              }
              refresh();
            })}
          >
            <h2>{user ? user.name : "Новый пользователь"}</h2>
            {user ? (
              <small>
                {user.email} · {user.active ? "Активен" : "Заблокирован"}
              </small>
            ) : (
              <>
                <label>
                  ФИО
                  <input name="name" required minLength={2} maxLength={160} />
                </label>
                <label>
                  Электронная почта
                  <input
                    type="email"
                    name="email"
                    autoComplete="off"
                    required
                  />
                </label>
                <Password label="Начальный пароль" />
              </>
            )}
            <label>
              Роль
              <select
                name="role"
                disabled={id === me.id}
                defaultValue={user?.role ?? "client"}
              >
                {Object.entries(roles).map(([role, title]) => (
                  <option key={role} value={role}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            {user && (
              <label>
                Доступ
                <select
                  name="active"
                  disabled={id === me.id}
                  defaultValue={String(user.active)}
                >
                  <option value="true">Разрешить вход</option>
                  <option value="false">Заблокировать</option>
                </select>
              </label>
            )}
            {id === me.id ? (
              <small>Собственную роль и доступ изменить нельзя.</small>
            ) : (
              <>
                {action.error}
                <button className="primary" disabled={action.busy}>
                  {user ? "Сохранить изменения" : "Создать"}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </>
  );
}

export function Products({
  notify,
  changed,
}: Refresh & { changed: () => void }) {
  const { pending, data, refresh } = useData<Product[]>("/admin/products");
  const [id, select] = useState<number>();
  const product = data?.find((p) => p.id === id);
  const action = useAction();
  return (
    <>
      <Title title="Страховые услуги">
        <button
          className="primary"
          onClick={() => {
            select(undefined);
            action.show("");
          }}
        >
          <Plus />
          Новая услуга
        </button>
      </Title>
      <div className="split">
        <section className="card list stack">
          <h2>Каталог</h2>
          {pending ||
            data?.map((p) => (
              <button
                key={p.id}
                className="item"
                aria-pressed={p.id === id}
                onClick={() => {
                  select(p.id);
                  action.show("");
                }}
              >
                <div>
                  <b>{p.name}</b>
                  <small>
                    {p.rate} % · × {p.risk}
                  </small>
                </div>
                <span className={"badge " + (p.visible ? "approved" : "")}>
                  {p.visible ? "В каталоге" : "Скрыта"}
                </span>
              </button>
            ))}
        </section>
        {data && (
          <form
            key={id ?? 0}
            className="card stack detail"
            onSubmit={action.submit(async (f) => {
              const v = fields(f);
              const p = await api<Product>(
                product ? "/admin/products/" + id : "/admin/products",
                {
                  ...v,
                  visible: v.visible === "true",
                  version: product?.version ?? 0,
                },
                product ? "PUT" : "POST",
              );
              select(p.id);
              refresh();
              changed();
              notify("Тариф сохранён");
            })}
          >
            <h2>{product ? "Изменить услугу" : "Новая услуга"}</h2>
            <label>
              Название
              <input
                required
                name="name"
                minLength={2}
                maxLength={160}
                defaultValue={product?.name}
              />
            </label>
            <label>
              Описание
              <textarea
                required
                name="description"
                minLength={5}
                maxLength={300}
                defaultValue={product?.description}
              />
            </label>
            <div className="columns">
              <label>
                Ставка, %
                <input
                  required
                  type="number"
                  step=".01"
                  name="rate"
                  min=".01"
                  max="10"
                  defaultValue={product?.rate ?? 1}
                />
              </label>
              <label>
                Коэффициент
                <input
                  required
                  type="number"
                  step=".01"
                  name="risk"
                  min=".1"
                  max="5"
                  defaultValue={product?.risk ?? 1}
                />
              </label>
            </div>
            <div className="columns">
              <label>
                Значок
                <select name="icon" defaultValue={product?.icon ?? "shield"}>
                  <option value="home">Дом</option>
                  <option value="car">Автомобиль</option>
                  <option value="plane">Самолёт</option>
                  <option value="shield">Защита</option>
                </select>
              </label>
              <label>
                Доступность
                <select
                  name="visible"
                  defaultValue={String(product?.visible ?? true)}
                >
                  <option value="true">Показывать</option>
                  <option value="false">Скрыть услугу</option>
                </select>
              </label>
            </div>
            {action.error}
            <button disabled={action.busy} className="primary">
              Сохранить
            </button>
          </form>
        )}
      </div>
    </>
  );
}
type Entry = {
  id: number;
  actor: number;
  action: string;
  target: number;
  created: string;
};
const labels: Record<string, string> = {
  register: "Регистрация",
  password: "Смена пароля",
  "ticket:new": "Регистрация / пересмотр",
  "ticket:review": "Рассмотрение",
  "ticket:waiting": "Запрошены документы",
  "ticket:approved": "Одобрение",
  "ticket:resolved": "Удовлетворено",
  "ticket:rejected": "Отказ",
  "product:create": "Создание услуги",
  "product:update": "Обновление услуги",
};
export function Audit() {
  const { data, pending } = useData<Entry[]>("/audit");
  return (
    <>
      <Title title="Журнал действий" />
      <div className="card stack">
        {pending ||
          data?.map((e) => (
            <div className="row event" key={e.id}>
              <div>
                <b>{labels[e.action] ?? e.action}</b>
                <small>
                  Пользователь № {e.actor} · Запись № {e.target}
                </small>
              </div>
              <small>{new Date(e.created).toLocaleString("ru-RU")}</small>
            </div>
          ))}
      </div>
    </>
  );
}
