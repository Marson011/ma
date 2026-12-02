import puppeteer from "puppeteer-core";
import { mkdir } from "node:fs/promises";

const base = process.env.APP_URL ?? "http://localhost:3000";
const shotDir = "/tmp/ma-shots";
await mkdir(shotDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });

const failures = [];
function check(name, condition, detail = "") {
  if (!condition) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  else console.log("ok", name);
}

async function setValue(selector, value) {
  const ok = await page.$eval(
    selector,
    (element, next) => {
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (!setter) return false;
      setter.call(element, next);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    },
    value,
  );
  if (!ok) throw new Error(`cannot set ${selector}`);
}

async function postTaskIntent(taskPath, intent) {
  const id = taskPath.split("/").pop() ?? "";
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }),
    page.evaluate((taskId, action) => {
      const form = document.createElement("form");
      form.method = "POST";
      form.action = "/api/tasks";
      for (const [name, value] of [
        ["intent", action],
        ["taskId", taskId],
      ]) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.append(input);
      }
      document.body.append(form);
      form.submit();
    }, id, intent),
  ]);
  await ready();
}

async function ready() {
  await page.waitForFunction(() => document.querySelector(".app, .auth-card"), { timeout: 20000 });
}

async function goto(path) {
  await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
  await ready();
}

async function clickSubmit(label) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }),
    page.evaluate((text) => {
      const button = [...document.querySelectorAll("button")].find((element) => element.textContent?.trim() === text);
      if (!button) throw new Error(`missing button ${text}`);
      button.click();
    }, label),
  ]);
  await ready();
}

async function balances() {
  return page.$eval(".app", (element) => ({
    username: element.dataset.username ?? "",
    credit: Number(element.dataset.credit),
    available: Number(element.dataset.available),
    escrow: Number(element.dataset.escrow),
  }));
}

async function flash() {
  return page.evaluate(() => ({
    error: document.querySelector(".flash-error")?.textContent?.trim() ?? "",
    ok: document.querySelector(".flash-ok")?.textContent?.trim() ?? "",
  }));
}

async function shot(name) {
  try {
    await page.screenshot({ path: `${shotDir}/${name}.png`, fullPage: true });
  } catch (error) {
    console.error("shot failed", name, error instanceof Error ? error.message : error);
    await page.screenshot({ path: `${shotDir}/${name}.png` }).catch(() => undefined);
  }
}

async function register(username, password) {
  await goto("/register");
  await setValue('input[name="username"]', username);
  await setValue('input[name="password"]', password);
  await setValue('input[name="confirm"]', password);
  await clickSubmit("注册并进入");
}

async function login(username, password) {
  await goto("/login");
  await setValue('input[name="username"]', username);
  await setValue('input[name="password"]', password);
  await clickSubmit("登录");
}

async function logout() {
  await goto("/me");
  await clickSubmit("退出登录");
}

async function postTask(title, description, reward) {
  await goto("/tasks/new");
  await setValue('input[name="title"]', title);
  await setValue('textarea[name="description"]', description);
  await setValue('input[name="reward"]', reward);
  await clickSubmit("发布并托管");
  return new URL(page.url()).pathname;
}

async function postItem(title, description, value, wants) {
  await goto("/items/new");
  await setValue('input[name="title"]', title);
  await setValue('textarea[name="description"]', description);
  await setValue('input[name="value"]', value);
  const inputs = await page.$$('input[name="want"]');
  for (let index = 0; index < wants.length; index += 1) {
    await inputs[index].evaluate((element, next) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(element, next);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }, wants[index]);
  }
  await clickSubmit("挂出去");
  return new URL(page.url()).pathname;
}

try {
  await register("林夏", "pass-linxia-1");
  let state = await balances();
  check("林夏 starting credit", state.credit === 100, JSON.stringify(state));
  check("林夏 starting balance", state.available === 10000 && state.escrow === 0, JSON.stringify(state));
  await shot("01-home-empty");

  const taskPath = await postTask("帮忙取一份文件", "前台柜子，今天下午取到即可。", "40");
  state = await balances();
  check("escrow after post", state.available === 6000 && state.escrow === 4000, JSON.stringify(state));
  const reward = await page.$eval(".reward-banner", (element) => ({
    reward: Number(element.dataset.reward),
    solver: Number(element.dataset.solverShare),
    fee: Number(element.dataset.fee),
  }));
  check("40 yuan split", reward.reward === 4000 && reward.solver === 3600 && reward.fee === 400, JSON.stringify(reward));
  await shot("02-task-open");

  await goto("/wallet");
  let ledger = await page.$$eval(".ledger li", (rows) =>
    rows.map((row) => ({ type: row.dataset.type, amount: Number(row.dataset.amount) })),
  );
  check("escrow ledger", ledger.some((row) => row.type === "escrow" && row.amount === -4000), JSON.stringify(ledger));

  await logout();
  await register("周予", "pass-zhouyu-1");
  await goto(taskPath);
  await clickSubmit("我来做");
  check("accepted", (await page.$eval(".stamp", (element) => element.dataset.status)) === "accepted");
  await setValue('textarea[name="body"]', "我现在过去。");
  await clickSubmit("发送");
  state = await balances();
  check("chat does not change solver credit", state.credit === 100 && state.available === 10000, JSON.stringify(state));

  await logout();
  await register("陈麦", "pass-chenmai-1");
  await goto(taskPath);
  const buttons = await page.$$eval("button", (nodes) => nodes.map((node) => node.textContent?.trim()));
  check("third user has no accept button", !buttons.includes("我来做"), buttons.join(","));
  check("third user sees lock copy", (await page.content()).includes("已经有人接了"));
  await postTaskIntent(taskPath, "accept");
  const forced = await flash();
  check("forced accept rejected", forced.error.includes("已经被接走了"), JSON.stringify(forced));

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto(taskPath);
  await setValue('textarea[name="body"]', "文件在前台，拿到后拍一张。");
  await clickSubmit("发送");
  const messages = await page.$$eval(".msg", (nodes) => nodes.map((node) => node.textContent ?? ""));
  check("both messages visible", messages.some((text) => text.includes("我现在过去")) && messages.some((text) => text.includes("文件在前台")), messages.join(" | "));
  await shot("03-task-chat");
  await clickSubmit("确认完成");
  check("completed stamp", (await page.$eval(".stamp", (element) => element.dataset.status)) === "completed");
  state = await balances();
  check("poster after complete", state.available === 6000 && state.escrow === 0, JSON.stringify(state));

  await logout();
  await login("周予", "pass-zhouyu-1");
  await goto("/wallet");
  state = await balances();
  ledger = await page.$$eval(".ledger li", (rows) =>
    rows.map((row) => ({ type: row.dataset.type, amount: Number(row.dataset.amount) })),
  );
  check("solver reward", state.available === 13600 && state.credit === 100, JSON.stringify(state));
  check("reward ledger", ledger.some((row) => row.type === "reward" && row.amount === 3600), JSON.stringify(ledger));
  await shot("04-wallet-reward");

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto("/wallet");
  ledger = await page.$$eval(".ledger li", (rows) =>
    rows.map((row) => ({ type: row.dataset.type, amount: Number(row.dataset.amount) })),
  );
  check("fee ledger", ledger.some((row) => row.type === "fee" && row.amount === -400), JSON.stringify(ledger));

  const task2 = await postTask("帮忙浇花", "出差两天，阳台那盆绿萝。", "20");
  state = await balances();
  check("second escrow", state.available === 4000 && state.escrow === 2000, JSON.stringify(state));

  await logout();
  await login("周予", "pass-zhouyu-1");
  await goto(task2);
  await clickSubmit("我来做");
  await clickSubmit("申请换单");
  state = await balances();
  check("request drop keeps credit", state.credit === 100, JSON.stringify(state));

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto(task2);
  state = await balances();
  check("escrow unchanged while drop pending", state.escrow === 2000 && state.available === 4000, JSON.stringify(state));
  await clickSubmit("同意换单");
  check("reopened", (await page.$eval(".stamp", (element) => element.dataset.status)) === "open");
  state = await balances();
  check("agree keeps escrow and credit", state.escrow === 2000 && state.credit === 100, JSON.stringify(state));

  await logout();
  await login("陈麦", "pass-chenmai-1");
  await goto(task2);
  await clickSubmit("我来做");
  check("third user can take reopened task", (await page.$eval(".stamp", (element) => element.dataset.status)) === "accepted");

  await logout();
  await login("林夏", "pass-linxia-1");
  const task3 = await postTask("帮忙带一瓶牛奶", "便利店常温的就行。", "10");
  state = await balances();
  check("third task escrow", state.available === 3000 && state.escrow === 3000, JSON.stringify(state));

  await logout();
  await login("周予", "pass-zhouyu-1");
  await goto(task3);
  await clickSubmit("我来做");
  await postTaskIntent(task3, "force_drop");
  const early = await flash();
  check("cannot force drop before refusal", early.error.includes("需要对方先拒绝"), JSON.stringify(early));
  state = await balances();
  check("credit unchanged after blocked drop", state.credit === 100, JSON.stringify(state));
  await clickSubmit("申请换单");

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto(task3);
  await clickSubmit("拒绝换单");
  state = await balances();
  check("refuse keeps money and credit", state.credit === 100 && state.escrow === 3000 && state.available === 3000, JSON.stringify(state));

  await logout();
  await login("周予", "pass-zhouyu-1");
  await goto(task3);
  await shot("05-refuse-drop");
  await clickSubmit("仍要退出");
  state = await balances();
  check("penalty credit", state.credit === 90, JSON.stringify(state));
  check("task reopened after penalty", (await page.$eval(".stamp", (element) => element.dataset.status)) === "open");
  await goto("/me");
  await shot("06-credit");

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto(task3);
  state = await balances();
  check("escrow intact after penalty drop", state.escrow === 3000 && state.available === 3000, JSON.stringify(state));
  const itemA = await postItem("一本旧画册", "边角有一点磨损，内页是完整的。", "20", ["手冲壶"]);
  state = await balances();
  check("posting an item does not charge", state.available === 3000 && state.escrow === 3000, JSON.stringify(state));

  await logout();
  await login("周予", "pass-zhouyu-1");
  await postItem("一只手冲壶", "陶瓷的，用过但没有裂。", "30", ["画册"]);
  await goto(itemA);
  await page.evaluate(() => {
    const select = document.querySelector('select[name="offerId"]');
    if (!(select instanceof HTMLSelectElement)) throw new Error("missing offer select");
    const option = [...select.options].find((entry) => entry.value);
    if (!option) throw new Error("no offer");
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await clickSubmit("发起沟通");
  await setValue('textarea[name="body"]', "壶是陶瓷的，可以换你的画册吗？");
  await clickSubmit("发送");
  const before = await balances();
  await clickSubmit("确认交换");
  state = await balances();
  check("first confirm does not charge", state.available === before.available && state.credit === 90, JSON.stringify(state));

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto(itemA);
  await setValue('textarea[name="body"]', "可以，画册你拿去。");
  await clickSubmit("发送");
  await clickSubmit("确认交换");
  state = await balances();
  check("exchange fee charged", state.available === 2800 && state.escrow === 3000, JSON.stringify(state));
  const itemStatus = await page.$eval(".stamp", (element) => element.dataset.status);
  check("item exchanged", itemStatus === "exchanged", itemStatus);
  await shot("07-exchange");

  await logout();
  await login("周予", "pass-zhouyu-1");
  await goto("/wallet");
  state = await balances();
  ledger = await page.$$eval(".ledger li", (rows) =>
    rows.map((row) => ({ type: row.dataset.type, amount: Number(row.dataset.amount) })),
  );
  check("counterparty exchange fee", state.available === 13300, JSON.stringify(state));
  check("exchange ledger", ledger.some((row) => row.type === "exchange_fee" && row.amount === -300), JSON.stringify(ledger));

  await logout();
  await login("林夏", "pass-linxia-1");
  await goto("/wallet");
  await setValue('input[name="amount"]', "10");
  await clickSubmit("提交提现");
  state = await balances();
  const withdrawal = await page.$eval(".plain-list li", (element) => ({
    status: element.dataset.status,
    amount: Number(element.dataset.amount),
  }));
  check("withdrawal recorded", state.available === 1800 && state.escrow === 3000 && withdrawal.status === "已提交" && withdrawal.amount === 1000, JSON.stringify({ state, withdrawal }));
  await shot("08-withdrawal");
  await setValue('input[name="amount"]', "100");
  await clickSubmit("提交提现");
  const over = await flash();
  state = await balances();
  check("withdrawal over balance rejected", over.error.includes("超过可用余额") && state.available === 1800, JSON.stringify({ over, state }));
  await shot("09-insufficient");

  await goto("/tasks/new");
  await setValue('input[name="title"]', "太大的一笔");
  await setValue('textarea[name="description"]', "这笔超过余额，应该被拒绝。");
  await setValue('input[name="reward"]', "40");
  await clickSubmit("发布并托管");
  const poor = await flash();
  state = await balances();
  check("post over balance rejected", poor.error.includes("可用余额不足") && state.available === 1800 && state.escrow === 3000, JSON.stringify({ poor, state }));

  await logout();
  await login("陈麦", "pass-chenmai-1");
  const cancelPath = await postTask("临时的事", "还没人接，我会取消。", "15");
  state = await balances();
  check("chen escrowed", state.available === 8500 && state.escrow === 1500, JSON.stringify(state));
  await goto(cancelPath);
  await clickSubmit("取消悬赏");
  state = await balances();
  check("cancel refunds escrow", state.available === 10000 && state.escrow === 0, JSON.stringify(state));
  await goto("/wallet");
  ledger = await page.$$eval(".ledger li", (rows) =>
    rows.map((row) => ({ type: row.dataset.type, amount: Number(row.dataset.amount) })),
  );
  check("refund ledger", ledger.some((row) => row.type === "escrow" && row.amount === 1500), JSON.stringify(ledger));

  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await goto("/");
  await shot("10-desktop-home");

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await logout();
  await shot("11-login");
} catch (error) {
  console.error(error);
  console.error("url", page.url());
  const html = await page.content().catch(() => "");
  console.error(html.slice(0, 1500));
  await shot("failure");
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  await browser.close();
}

if (failures.length > 0) {
  console.error("\nFAILED");
  for (const failure of failures) console.error("-", failure);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");
