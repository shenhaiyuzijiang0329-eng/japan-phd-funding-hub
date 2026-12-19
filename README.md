# Japan PhD Funding Hub

独立网站：GitHub Pages（静态前端） + Supabase Auth（私人登录） + Supabase PostgreSQL（私人数据库）。

## 重要：隐私模型

GitHub Pages本身是公开静态托管。网页源代码和前端文件可被任何人下载；本项目通过Supabase身份验证及PostgreSQL Row Level Security（RLS）保护数据库中的个人资助记录。

- Supabase Auth关闭公开注册。
- 由管理员在Supabase控制台手动创建唯一允许登录的用户。
- 每张业务表都有`owner_id`，RLS仅允许`owner_id = auth.uid()`的用户读取和修改。
- 前端只使用Supabase URL及anon/publishable key。
- **绝对不要**把`service_role`、secret key或数据库密码写进`config.js`或提交到GitHub。

若希望连网页源代码也不能被公众下载，需要改用带访问控制的托管平台；GitHub Pages免费版不提供真正的私有网页托管。

## A. 创建Supabase项目

1. 打开 https://supabase.com/ 并登录/注册。
2. 创建新项目，例如`japan-phd-funding-hub`。
3. 选择离日本较近的区域（例如Tokyo，如项目创建时可选）。
4. 设置强数据库密码并妥善保存。
5. 项目创建后进入 Project Settings → API（或Connect/API Keys）。
6. 复制 Project URL 与 publishable/anon key。

## B. 创建私人数据库

1. Supabase项目 → SQL Editor → New query。
2. 打开本项目`s​​upabase/schema.sql`（文件路径为`supabase/schema.sql`）。
3. 全部复制并执行。
4. 检查 Table Editor 中是否出现：
   - funding_items
   - deadline_items
   - application_tasks
   - daily_briefs
   - change_log

RLS策略已在SQL中启用。

## C. 只创建你自己的登录账号

1. Supabase → Authentication → Providers → Email，启用Email provider。
2. 关闭“Allow new users to sign up / Enable sign ups”公开注册。
3. Supabase → Authentication → Users → Add user。
4. 手动创建你的邮箱账号并设置密码；建议选择已确认邮箱的管理员创建方式。
5. 不要在网站前端提供注册入口。
6. Authentication → URL Configuration中，稍后加入最终GitHub Pages网址作为Site URL和Redirect URL。

## D. 配置前端

编辑`config.js`：

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://你的项目ID.supabase.co",
  SUPABASE_ANON_KEY: "你的publishable或anon key"
};
```

anon/publishable key是浏览器端公开密钥，安全性依赖RLS；不要使用service_role/secret key。

## E. 创建GitHub仓库并上传文件

1. 登录 https://github.com/
2. 新建仓库，建议名称：`japan-phd-funding-hub`。
3. 建议仓库设为Public，因为GitHub Pages免费计划通常要求公开仓库；注意这意味着网站源代码公开，但Supabase数据库仍由RLS保护。
4. 上传本项目全部文件和目录，尤其是：
   - `index.html`
   - `styles.css`
   - `app.js`
   - `config.js`
   - `supabase/schema.sql`
   - `.github/workflows/pages.yml`
5. Commit changes。

## F. 启用GitHub Pages

1. 仓库 → Settings → Pages。
2. Build and deployment → Source选择GitHub Actions。
3. Actions页确认“Deploy static site to GitHub Pages”工作流运行成功。
4. GitHub会显示站点网址，格式：
   `https://你的GitHub用户名.github.io/japan-phd-funding-hub/`
5. 将这个确切网址添加到Supabase Authentication → URL Configuration的Site URL和Redirect URLs。

部署完成后，使用创建的邮箱密码登录。

## G. 验证私人访问

- 未登录时只能看到登录界面。
- 登录后才能读取数据库。
- 关闭公开注册。
- 用第二个测试账号验证：没有属于该账号的owner_id数据，不能读取你的记录。
- 不要向任何人分享密码、service_role key或数据库密码。

## H. 数据管理

网站可以添加项目、申请任务、归档项目、导入JSON及导出备份。初始数据库为空；历史日报不会自动变成数据库记录。

如需导入数据，使用“日报与变更记录”页面的JSON导入。建议先人工复核官方链接、公告年度、截止日期及状态。

## I. 当前版本的边界

- 每日情报仍在ChatGPT原对话生成；当前网站尚未与日报自动同步。
- 网站没有自动联网抓取官方公告的后台任务。
- Supabase免费套餐可能有使用量、休眠及容量限制，需以Supabase当期套餐条款为准。
- GitHub Pages免费发布不等于私有源代码；私人数据由Supabase Auth + RLS保护。


## J. 每日自动检索（北京时间09:00）与待审核队列

本版本增加GitHub Actions每日工作流：
- 每天01:00 UTC运行，即北京时间09:00。
- 对日语、中文、英语官方站点执行预设检索。
- 使用Google Programmable Search JSON API获取候选公告。
- 通过Supabase service_role REST API写入`discovered_notices`表。
- 按`owner_id + source_url`去重；已存在记录不会每天重复新增。
- 所有发现默认状态为“待审核”，不会自动进入正式资助项目表。
- 管理员在网站“公告审核”页面核对官方原文后，再手动发布到正式数据库。

### 需要额外配置的GitHub Actions Secrets

在GitHub仓库 → Settings → Secrets and variables → Actions → New repository secret中添加：

1. `GOOGLE_CSE_API_KEY`：Google Programmable Search JSON API key。
2. `GOOGLE_CSE_CX`：Programmable Search Engine的Search engine ID。
3. `SUPABASE_URL`：Supabase Project URL。
4. `SUPABASE_SERVICE_ROLE_KEY`：Supabase service_role/secret key（只放GitHub Actions Secret，绝不放前端）。
5. `SUPABASE_OWNER_USER_ID`：你在Supabase Authentication → Users中账号的UUID。

### 配置Google搜索

1. 在 https://programmablesearchengine.google.com/ 创建一个搜索引擎。
2. 将搜索范围设为整个网络（Search the entire web），检索语句本身会优先限定官方域名。
3. 在Google Cloud Console启用Custom Search JSON API并创建API key。
4. 复制Search engine ID和API key，分别添加为GitHub Secrets。
5. Google API的免费额度、可用性及计费以Google当前政策为准。

### 执行和检查

- GitHub仓库 → Actions → Daily official funding discovery。
- 可以点Run workflow手动测试。
- 运行成功后，Supabase `discovered_notices`表应出现`待审核`记录。
- GitHub Actions日志会显示本次写入数量；不要在日志中打印任何密钥。
- GitHub定时任务可能因平台排队而稍有延迟，09:00不是严格的实时保证。

### 审核流程

搜索结果只是线索。审核者必须打开官方原文，核对公告年度、申请对象、金额、在籍月数、并给限制、校内截止和外部截止。确认后再通过网站审核界面发布；无法核实的项目保留待审核或标记排除。

### 自动更新边界

此工作流自动发现并去重候选公告，不会自动判断复杂资格，也不会自动将搜索摘要当成官方事实。每日日报对话和网站数据库目前仍是两个独立系统；如要把ChatGPT每日简报直接同步入库，需要另外配置一个安全的导入接口或受控人工导入流程。
