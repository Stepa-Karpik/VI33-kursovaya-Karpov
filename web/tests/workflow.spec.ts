import { test, expect, type Page } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const password = "example-password-for-tests";
async function login(page: Page, email: string) {
  await page.goto("/");
  await button(page, "Войти").click();
  await page.getByLabel("Электронная почта").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await button(page, "Войти").click();
  await expect(page.locator(".desk")).toBeVisible();
}

test("клиент, менеджер и администратор", async ({ browser, page }) => {
  const email = "polis-" + Date.now() + "@example.org";
  const failures: string[] = [];
  page.on("pageerror", (err) => failures.push(err.message));
  await page.goto("/");
  await expect(page.getByText("12 000 ₽", { exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "../.local/home.png", fullPage: true });
  await button(page, "6 месяцев").click();
  await button(page, "Рассчитать").click();
  await expect(page.getByText("6 000 ₽", { exact: true })).toBeVisible();
  await button(page, "Оформить полис").click();
  await button(page, "Зарегистрироваться").click();
  await page.locator("input[name=name]").fill("Ирина Котова");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await page.locator("input[name=confirm]").fill(password);
  await button(page, "Создать аккаунт").click();
  await expect(
    page.getByText("Аккаунт создан.", { exact: false }),
  ).toBeVisible();
  await page.locator("input[name=password]").fill(password);
  await button(page, "Войти").click();
  await page
    .locator("input[name=location]")
    .fill("г. Ростов-на-Дону, ул. Тестовая, д. 1");
  await button(page, "Отправить").click();
  const num = await page.locator("article h2").first().innerText();
  expect(num).toContain("APP-");
  await page.screenshot({ path: "../.local/ticket.png", fullPage: true });
  const manager = await browser.newPage();
  await login(manager, "manager@example.org");
  await manager.getByLabel("Поиск", { exact: true }).fill(num);
  await button(manager, "Взять в работу").click();
  await manager.locator("textarea").fill("Документы в порядке.");
  await manager.getByRole("checkbox").check();
  await button(manager, "Подтвердить решение").click();
  await expect(manager.locator("article .badge")).toHaveText("Одобрено");
  await page.reload();
  await expect(page.locator(".policy")).toBeVisible();
  await button(page, "Сообщить о страховом случае").click();
  await page.locator("textarea").fill("Залив кухни. Повреждён потолок.");
  await button(page, "Отправить").click();
  const claim = await page.locator("article h2").first().innerText();
  await button(manager, "Обновить").click();
  await button(manager, "Страховые случаи").click();
  await manager.getByLabel("Поиск", { exact: true }).fill(claim);
  await button(manager, "Взять в работу").click();
  await manager.getByRole("combobox").selectOption("reject");
  await manager.locator("textarea").fill("Требуется пересмотр оснований.");
  await manager.getByRole("checkbox").check();
  await button(manager, "Подтвердить решение").click();
  await expect(manager.locator("article .badge")).toHaveText("Отказано");
  await button(page, "Обновить").click();
  await button(page, "Подать апелляцию").click();
  await page.locator("textarea").fill("Прошу пересмотреть отказ.");
  await button(page, "Отправить").click();
  const id = await page.locator("article h2").first().innerText();
  const admin = await browser.newPage();
  await login(admin, "admin@example.org");
  await button(admin, "Обращения").click();
  await button(admin, "Апелляции").click();
  await admin.getByLabel("Поиск", { exact: true }).fill(id);
  await button(admin, "Взять в работу").click();
  await admin.locator("textarea").fill("Согласовано повторное рассмотрение.");
  await button(admin, "Подтвердить решение").click();
  await expect(admin.locator("article .badge")).toHaveText("Удовлетворено");
  await button(admin, "Страховые услуги").click();
  await expect(admin.getByText("Имущество", { exact: true })).toBeVisible();
  await button(admin, "Журнал").click();
  await expect(admin.getByText("Удовлетворено").first()).toBeVisible();
  await button(page, "Выйти").click();
  await button(page, "Выйти из аккаунта").click();
  await expect(button(page, "Войти")).toBeVisible();
  expect(failures).toEqual([]);
  await manager.close();
  await admin.close();
});
test("узкий экран", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(button(page, "Рассчитать")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "../.local/mobile.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await login(page, "client@example.org");
  await expect(
    page.getByRole("heading", { name: "Личный кабинет" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
